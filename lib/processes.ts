import "server-only";

import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { mediaRemote } from "@/lib/media";
import { freshPcReport } from "@/lib/pc-report";

// The host PC's running programs, shared by game detection and the open-apps
// panel. The list itself never leaves the server: callers match it against
// the owner's lists and only pass on what matched.

const execFileAsync = promisify(execFile);

/** One snapshot is shared for this long so both features spawn one shell. */
const SNAPSHOT_TTL_MS = 4_000;

export type RunningProcess = {
  /** Lower-case executable name, e.g. "robloxplayerbeta.exe". */
  name: string;
  /** Null when Windows hides it: anti-cheat protects some games (Rust). */
  path: string | null;
  startedAt: number | null;
  /** True when the process owns a visible top-level window. */
  hasWindow: boolean;
};

// Programs with a hidden path are listed by name, but only with a window open.
const SCRIPT =
  "Get-Process | Where-Object { $_.Path -or $_.MainWindowHandle -ne 0 } | ForEach-Object { " +
  "$t = try { $_.StartTime.ToUniversalTime().ToString('o') } catch { '' }; " +
  "$w = if ($_.MainWindowHandle -ne 0) { '1' } else { '0' }; " +
  "$p = if ($_.Path) { $_.Path } else { $_.ProcessName + '.exe' }; " +
  "\"$p|$t|$w\" }";

async function snapshot(): Promise<RunningProcess[] | null> {
  // Split hosting: the owner's PC reports its programs (none while it's off).
  if (mediaRemote()) return freshPcReport()?.processes ?? [];
  if (process.platform !== "win32") return null;

  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", SCRIPT],
    { windowsHide: true, timeout: 8_000, maxBuffer: 8 * 1024 * 1024 },
  );

  const running: RunningProcess[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const parts = line.trim().split("|");
    if (parts.length < 3) continue;
    const hasWindow = parts.pop() === "1";
    const time = Date.parse(parts.pop() ?? "");
    const filePath = parts.join("|").trim();
    const name = filePath.split(/[\\/]/).pop()?.toLowerCase();
    if (!name) continue;
    running.push({
      name,
      path: /[\\/]/.test(filePath) ? filePath : null,
      startedAt: Number.isFinite(time) ? time : null,
      hasWindow,
    });
  }
  return running;
}

let cached: { value: RunningProcess[] | null; at: number } | null = null;
let inFlight: Promise<RunningProcess[] | null> | null = null;

/** Running programs, or null off Windows. Throws if PowerShell fails. */
export async function runningProcesses(): Promise<RunningProcess[] | null> {
  if (cached && Date.now() - cached.at < SNAPSHOT_TTL_MS) return cached.value;

  inFlight ??= snapshot()
    .then((value) => {
      cached = { value, at: Date.now() };
      return value;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/**
 * Executable names of programs with a window open right now, for the admin's
 * "pick from what's running" helper. Admin-only.
 */
export async function windowedProcessNames(): Promise<string[]> {
  try {
    const running = await runningProcesses();
    if (!running) return [];
    const names = new Set(
      running.filter((proc) => proc.hasWindow).map((proc) => proc.name),
    );
    return [...names].sort();
  } catch {
    return [];
  }
}
