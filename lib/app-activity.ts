import "server-only";

import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { db } from "@/lib/db";
import { runningGames } from "@/lib/game-activity";
import { mediaCommand, mediaRemote } from "@/lib/media";
import { runningProcesses } from "@/lib/processes";
import { parseTrackedApps, type TrackedApp } from "@/lib/tracked-apps";

// The public "$ tasklist" panel. Only apps on the owner's approved list and
// recognised games (the same detection as the game card) are matched; window titles, paths and every other process stay on the server.

const execFileAsync = promisify(execFile);

/** How long one answer is shared between visitors. */
const ACTIVITY_TTL_MS = 5_000;
const LIST_TTL_MS = 60_000;

export type OpenApp = {
  process: string;
  label: string;
  /** When the app's oldest process started, if Windows reported it. */
  startedAt: number | null;
  /** True for a detected game rather than an app from the list. */
  game?: boolean;
};

export type AppActivity =
  | { status: "live"; apps: OpenApp[]; sampledAt: number }
  | { status: "unavailable"; sampledAt: number };

let listCache: { apps: TrackedApp[]; loadedAt: number } | null = null;
let cached: AppActivity | null = null;
let inFlight: Promise<AppActivity> | null = null;
/** Executable path last seen for each approved app, for its icon. */
const seenPaths = new Map<string, string>();
const iconCache = new Map<string, Buffer | null>();
/** Game executables seen running, so their icons may be served too. */
const seenGames = new Set<string>();

async function approvedApps() {
  if (listCache && Date.now() - listCache.loadedAt < LIST_TTL_MS) {
    return listCache.apps;
  }
  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { trackedApps: true },
  });
  listCache = {
    apps: parseTrackedApps(profile?.trackedApps).apps,
    loadedAt: Date.now(),
  };
  return listCache.apps;
}

async function detect(): Promise<AppActivity> {
  const sampledAt = Date.now();
  const approved = await approvedApps();
  // An empty list hides the panel, so there is nothing to detect.
  if (approved.length === 0) return { status: "live", apps: [], sampledAt };

  const running = await runningProcesses();
  if (!running) return { status: "unavailable", sampledAt };

  const apps: OpenApp[] = [];
  for (const app of approved) {
    const matches = running.filter((proc) => proc.name === app.process);
    if (matches.length === 0) continue;

    const starts = matches
      .map((proc) => proc.startedAt)
      .filter((time): time is number => time !== null);
    const path = matches.find((proc) => proc.path)?.path;
    if (path) seenPaths.set(app.process, path);

    apps.push({
      process: app.process,
      label: app.label,
      startedAt: starts.length > 0 ? Math.min(...starts) : null,
    });
  }

  for (const game of await runningGames(running)) {
    if (apps.some((app) => app.process === game.process)) continue;
    seenGames.add(game.process);
    if (game.path) seenPaths.set(game.process, game.path);
    apps.push({
      process: game.process,
      label: game.title,
      startedAt: game.startedAt,
      game: true,
    });
  }

  // Games first, then most recently opened, like a "what I just launched" feed.
  apps.sort(
    (a, b) =>
      Number(Boolean(b.game)) - Number(Boolean(a.game)) ||
      (b.startedAt ?? 0) - (a.startedAt ?? 0),
  );
  return { status: "live", apps, sampledAt };
}

/** Approved apps running on this PC, shared by every visitor for a few seconds. */
export async function getAppActivity(): Promise<AppActivity> {
  if (cached && Date.now() - cached.sampledAt < ACTIVITY_TTL_MS) return cached;

  inFlight ??= detect()
    .catch((error: unknown) => {
      console.error(
        "Open app detection failed",
        error instanceof Error ? error.message : error,
      );
      return { status: "unavailable", sampledAt: Date.now() } as const;
    })
    .then((state) => {
      cached = state;
      return state;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

const ICON_SCRIPT =
  "Add-Type -AssemblyName System.Drawing; " +
  "$i = [System.Drawing.Icon]::ExtractAssociatedIcon($env:PERSONAL_APP_PATH); " +
  "$m = New-Object System.IO.MemoryStream; " +
  "$i.ToBitmap().Save($m, [System.Drawing.Imaging.ImageFormat]::Png); " +
  "[Convert]::ToBase64String($m.ToArray())";

/**
 * The Windows icon of an approved app or detected game as a PNG, or null.
 * Only apps that have been seen running can be asked for.
 */
export async function getAppIcon(processName: string): Promise<Buffer | null> {
  const name = processName.toLowerCase();
  const approved = await approvedApps();
  if (!approved.some((app) => app.process === name) && !seenGames.has(name)) {
    return null;
  }
  if (iconCache.has(name)) return iconCache.get(name) ?? null;

  const path = seenPaths.get(name);
  if (!path || (process.platform !== "win32" && !mediaRemote())) return null;

  let icon: Buffer | null = null;
  // Split hosting: the program runs on the owner's PC, so ask it for the icon.
  if (mediaRemote()) {
    const result = await mediaCommand("icon", { path });
    const data = result.ok && typeof result.data.png === "string" ? Buffer.from(result.data.png, "base64") : null;
    icon = data && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? data : null;
    if (result.ok) iconCache.set(name, icon);
    return icon;
  }
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", ICON_SCRIPT],
      {
        windowsHide: true,
        timeout: 8_000,
        // The path goes in through the environment, never the script text.
        env: { ...process.env, PERSONAL_APP_PATH: path },
      },
    );
    const data = Buffer.from(stdout.trim(), "base64");
    // PNG signature check: never serve anything else.
    if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      icon = data;
    }
  } catch {
    icon = null;
  }
  iconCache.set(name, icon);
  return icon;
}

/** Re-read the list after the admin saves it. */
export function resetAppActivityCache() {
  listCache = null;
  cached = null;
}
