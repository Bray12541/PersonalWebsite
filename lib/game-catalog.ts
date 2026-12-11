import "server-only";

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

// A catalogue of known PC games, built from Discord's public list of
// "detectable" applications (the same list Discord uses for "Playing …").
// It lets the site recognise games automatically without the owner listing
// every executable. The list is downloaded at most once a day and kept on disk.

const SOURCE_URL = "https://discord.com/api/v10/applications/detectable";
const REFRESH_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 30 * 60 * 1000;

export type CatalogGame = {
  /** Stable key for session tracking, e.g. "discord:363445589247131668". */
  key: string;
  title: string;
  coverUrl: string | null;
};

type CatalogEntry = {
  /** Lower-case path suffix with forward slashes, e.g. "_retail_/wow.exe". */
  suffix: string;
  id: string;
  name: string;
  icon: string | null;
};

type CatalogFile = { fetchedAt: number; entries: CatalogEntry[] };

type DetectableApp = {
  id?: string;
  name?: string;
  icon_hash?: string | null;
  executables?: { name?: string; os?: string; is_launcher?: boolean }[];
};

/** Executable names too generic to trust on their own (no folder in the entry). */
const GENERIC_NAMES = new Set([
  "game.exe",
  "launcher.exe",
  "client.exe",
  "engine.exe",
  "start.exe",
  "setup.exe",
  "main.exe",
  "app.exe",
  "play.exe",
  "run.exe",
  "nw.exe",
  "autorun.exe",
  "dosbox.exe",
  "java.exe",
  "javaw.exe",
  "python.exe",
  "electron.exe",
]);

let index: Map<string, CatalogEntry[]> | null = null;
let loadedAt = 0;
let lastAttempt = 0;
let loading: Promise<void> | null = null;

function cacheFile() {
  return path.join(process.cwd(), ".data", "game-catalog.json");
}

function buildIndex(entries: CatalogEntry[]) {
  const byName = new Map<string, CatalogEntry[]>();
  for (const entry of entries) {
    const name = entry.suffix.split("/").pop() ?? entry.suffix;
    const list = byName.get(name);
    if (list) list.push(entry);
    else byName.set(name, [entry]);
  }
  return byName;
}

function compact(apps: DetectableApp[]): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  for (const app of apps) {
    if (!app.id || !app.name) continue;
    for (const executable of app.executables ?? []) {
      if (executable.os !== "win32" || executable.is_launcher) continue;
      const suffix = executable.name?.trim().toLowerCase().replace(/\\/g, "/");
      if (!suffix || !suffix.endsWith(".exe")) continue;
      // Bare generic names ("game.exe") would match unrelated programs.
      if (!suffix.includes("/") && GENERIC_NAMES.has(suffix)) continue;
      entries.push({
        suffix,
        id: app.id,
        name: app.name,
        icon: app.icon_hash ?? null,
      });
    }
  }
  return entries;
}

async function readCache(): Promise<CatalogFile | null> {
  try {
    const parsed = JSON.parse(await readFile(cacheFile(), "utf8")) as CatalogFile;
    return Array.isArray(parsed.entries) ? parsed : null;
  } catch {
    return null;
  }
}

async function download(): Promise<CatalogFile | null> {
  const response = await fetch(SOURCE_URL, {
    headers: { Accept: "application/json", "User-Agent": "personal-site" },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    console.error(`Game catalogue download failed with ${response.status}`);
    return null;
  }

  const file: CatalogFile = {
    fetchedAt: Date.now(),
    entries: compact((await response.json()) as DetectableApp[]),
  };

  const target = cacheFile();
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(`${target}.tmp`, JSON.stringify(file));
  await rename(`${target}.tmp`, target);
  return file;
}

async function load() {
  lastAttempt = Date.now();

  if (!index) {
    const cached = await readCache();
    if (cached) {
      index = buildIndex(cached.entries);
      loadedAt = cached.fetchedAt;
    }
  }

  if (index && Date.now() - loadedAt < REFRESH_MS) return;

  try {
    const fresh = await download();
    if (fresh) {
      index = buildIndex(fresh.entries);
      loadedAt = fresh.fetchedAt;
    }
  } catch (error) {
    console.error(
      "Game catalogue download failed",
      error instanceof Error ? error.message : error,
    );
  }
}

/**
 * Start loading or refreshing the catalogue in the background. Detection never
 * waits on it: until the first load finishes only the owner's own list is used.
 */
export function ensureGameCatalog() {
  const stale = !index || Date.now() - loadedAt >= REFRESH_MS;
  if (!stale || loading || Date.now() - lastAttempt < RETRY_MS) return;
  loading = load().finally(() => {
    loading = null;
  });
}

/**
 * Look up a running program by its full path, or by its bare executable name
 * when Windows hides the path (anti-cheat does that for games like Rust).
 */
export function matchCatalogGame(executablePath: string): CatalogGame | null {
  if (!index) return null;

  const normalized = executablePath.toLowerCase().replace(/\\/g, "/");
  if (normalized.includes("/windows/")) return null;

  const name = normalized.split("/").pop() ?? "";
  const candidates = index.get(name);
  if (!candidates) return null;

  // Without a folder to compare, only trust a name that belongs to one game.
  if (!normalized.includes("/")) {
    const ids = new Set(candidates.map((entry) => entry.id));
    if (ids.size > 1 || GENERIC_NAMES.has(name)) return null;
  }

  // Prefer the most specific match (longest path suffix).
  let best: CatalogEntry | null = null;
  for (const entry of candidates) {
    const matches = entry.suffix.includes("/")
      ? !normalized.includes("/") || normalized.endsWith(`/${entry.suffix}`)
      : true;
    if (matches && (!best || entry.suffix.length > best.suffix.length)) {
      best = entry;
    }
  }
  if (!best) return null;

  return {
    key: `discord:${best.id}`,
    title: best.name,
    coverUrl: best.icon
      ? `https://cdn.discordapp.com/app-icons/${best.id}/${best.icon}.png?size=256`
      : null,
  };
}
