import "server-only";

import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { activeCustomStatus } from "@/lib/control";
import { mediaRemote } from "@/lib/media";
import { remoteIdleMs } from "@/lib/pc-report";
import { getRecentGames } from "@/lib/profile";

/**
 * "Online" / "last seen" for the hero. The site runs on the owner's PC, so
 * Windows' last keyboard/mouse input is the best signal. Off Windows (or when
 * the server runs outside the owner's desktop session) it falls back to the
 * last recorded game session. Times are rounded so the page never shows
 * minute-by-minute activity.
 */

const execFileAsync = promisify(execFile);

/** Idle shorter than this counts as online. */
const ONLINE_IDLE_MS = 5 * 60_000;
/** How long one answer is shared between visitors. */
const PRESENCE_TTL_MS = 60_000;
const ROUND_MS = 5 * 60_000;

export type Presence =
  | { status: "online" }
  | { status: "away"; lastSeenAt: number }
  | { status: "unknown" }
  // Set from Personal Control ("brb", "studying"…) for a while.
  | { status: "custom"; text: string };

const IDLE_SCRIPT =
  "Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;" +
  "public static class PersonalIdle{[StructLayout(LayoutKind.Sequential)]struct L{public uint cbSize;public uint dwTime;}" +
  '[DllImport("user32.dll")]static extern bool GetLastInputInfo(ref L l);' +
  "public static long Ms(){L l=new L();l.cbSize=(uint)Marshal.SizeOf(typeof(L));" +
  "if(!GetLastInputInfo(ref l))return -1;return unchecked((uint)Environment.TickCount-l.dwTime);}}'; " +
  "[PersonalIdle]::Ms()";

async function windowsIdleMs(): Promise<number | null> {
  // Split hosting: the owner's PC reports its idle time; while it's off, the
  // last report ages, so the hero shows "last seen" from when it went quiet.
  if (mediaRemote()) return remoteIdleMs();
  if (process.platform !== "win32") return null;
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", IDLE_SCRIPT],
      { windowsHide: true, timeout: 8_000 },
    );
    const value = Number(stdout.trim());
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

let cached: { value: Presence; at: number } | null = null;
let inFlight: Promise<Presence> | null = null;

async function detect(): Promise<Presence> {
  const now = Date.now();
  const idle = await windowsIdleMs();

  if (idle !== null) {
    if (idle < ONLINE_IDLE_MS) return { status: "online" };
    return {
      status: "away",
      lastSeenAt: Math.floor((now - idle) / ROUND_MS) * ROUND_MS,
    };
  }

  const [latest] = await getRecentGames(1);
  if (!latest) return { status: "unknown" };
  return {
    status: "away",
    lastSeenAt: Math.floor(latest.lastPlayedAt.getTime() / ROUND_MS) * ROUND_MS,
  };
}

export async function getPresence(): Promise<Presence> {
  const custom = activeCustomStatus();
  if (custom) return { status: "custom", text: custom };

  if (cached && Date.now() - cached.at < PRESENCE_TTL_MS) return cached.value;

  inFlight ??= detect()
    .catch((): Presence => ({ status: "unknown" }))
    .then((value) => {
      cached = { value, at: Date.now() };
      return value;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

export function lastSeenText(presence: Presence, now = Date.now()) {
  if (presence.status === "online") return "online";
  if (presence.status === "unknown") return null;
  if (presence.status === "custom") return presence.text;
  const minutes = Math.max(5, Math.floor((now - presence.lastSeenAt) / 60_000));
  if (minutes < 60) return `last_seen ${minutes}m_ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `last_seen ${hours}h_ago`;
  return `last_seen ${Math.floor(hours / 24)}d_ago`;
}
