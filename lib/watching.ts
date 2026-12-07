import "server-only";

import fs from "node:fs";
import path from "node:path";

// Who is watching which Movies & more video. Each playing tab sends a
// heartbeat, and a viewer counts as "watching now" for WINDOW_MS after their
// last one. Public code only ever gets counts (watchingCounts); the owner's
// Personal Control app also sees the viewer log (watchLog): IP, country,
// device, which video and where they stopped. The log is kept for LOG_KEEP_MS
// in .data/watch-log.json so a restart doesn't wipe it.

const WINDOW_MS = 45_000;
const LOG_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const LOG_MAX = 300;
const LOG_FILE = path.join(process.cwd(), ".data", "watch-log.json");

export type WatchRecord = {
  videoId: string;
  title: string;
  sisOnly: boolean;
  ip: string;
  country: string | null;
  device: string;
  /** Seconds into the video at the last heartbeat. */
  position: number;
  duration: number | null;
  firstSeen: number;
  lastSeen: number;
  /** False once they paused, finished or closed the tab. */
  playing: boolean;
};

export type Viewer = {
  ip: string;
  country: string | null;
  device: string;
};

/** Keyed by `${viewer hash}:${video id}`. */
let log: Map<string, WatchRecord> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function records() {
  if (log) return log;
  log = new Map();
  try {
    const saved = JSON.parse(fs.readFileSync(LOG_FILE, "utf8")) as [string, WatchRecord][];
    const cutoff = Date.now() - LOG_KEEP_MS;
    for (const [key, record] of saved) {
      // Nobody is still mid-heartbeat across a restart.
      if (record.lastSeen >= cutoff) log.set(key, { ...record, playing: false });
    }
  } catch {
    // No log yet, or unreadable: start fresh.
  }
  return log;
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
      fs.writeFileSync(LOG_FILE, JSON.stringify([...records()]));
    } catch (error) {
      console.error("Saving watch log failed", error instanceof Error ? error.message : error);
    }
  }, 5_000);
  saveTimer.unref?.();
}

function prune(now: number) {
  const all = records();
  for (const [key, record] of all) {
    if (now - record.lastSeen > LOG_KEEP_MS) all.delete(key);
  }
  if (all.size > LOG_MAX) {
    const oldest = [...all].sort((a, b) => a[1].lastSeen - b[1].lastSeen);
    for (const [key] of oldest.slice(0, all.size - LOG_MAX)) all.delete(key);
  }
}

function isLive(record: WatchRecord, now: number) {
  return record.playing && now - record.lastSeen <= WINDOW_MS;
}

function cleanTime(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.min(value, 60 * 60 * 24)
    : null;
}

/** Record that `viewer` is playing video `id` right now. */
export function recordWatching(
  video: { id: string; title: string; sisOnly: boolean },
  viewerKey: string,
  viewer: Viewer,
  time: unknown,
  duration: unknown,
) {
  const now = Date.now();
  const key = `${viewerKey}:${video.id}`;
  const previous = records().get(key);
  records().set(key, {
    videoId: video.id,
    title: video.title,
    sisOnly: video.sisOnly,
    ...viewer,
    position: cleanTime(time) ?? previous?.position ?? 0,
    duration: cleanTime(duration) ?? previous?.duration ?? null,
    firstSeen: previous?.firstSeen ?? now,
    lastSeen: now,
    playing: true,
  });
  prune(now);
  scheduleSave();
}

/** Stop counting `viewer` on video `id` (they paused or left). */
export function stopWatching(id: string, viewerKey: string, time: unknown) {
  const record = records().get(`${viewerKey}:${id}`);
  if (!record) return;
  record.playing = false;
  record.lastSeen = Date.now();
  record.position = cleanTime(time) ?? record.position;
  scheduleSave();
}

/**
 * Live counts per video, split into the public list and Sis Movies. Sis
 * counts are only included when `includeSis` (the visitor has unlocked it).
 */
export function watchingCounts(includeSis: boolean) {
  const now = Date.now();
  const counts: Record<string, number> = {};
  let watch = 0;
  let sis = 0;
  for (const record of records().values()) {
    if (!isLive(record, now)) continue;
    if (record.sisOnly) {
      if (!includeSis) continue;
      sis += 1;
    } else {
      watch += 1;
    }
    counts[record.videoId] = (counts[record.videoId] ?? 0) + 1;
  }
  return { counts, watch, sis: includeSis ? sis : null };
}

/** The owner-only viewer log, live viewers first, then most recent. */
export function watchLog() {
  const now = Date.now();
  prune(now);
  return [...records().values()]
    .map((record) => ({ ...record, live: isLive(record, now) }))
    .sort((a, b) => Number(b.live) - Number(a.live) || b.lastSeen - a.lastSeen);
}
