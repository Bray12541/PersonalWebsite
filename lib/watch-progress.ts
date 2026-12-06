// Client-safe: where a visitor stopped watching each video, kept only in their
// own browser (localStorage). Nothing is sent to the server.

const PREFIX = "personal:watch:";
/** Shorter than this into a video isn't worth resuming. */
export const RESUME_MIN_SECONDS = 10;
/** This close to the end counts as finished. */
export const FINISHED_MARGIN_SECONDS = 30;

export type WatchProgress = { time: number; duration: number; at: number };

export function readWatchProgress(id: string): WatchProgress | null {
  try {
    const raw = localStorage.getItem(PREFIX + id);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<WatchProgress>;
    if (typeof value.time !== "number" || typeof value.duration !== "number") return null;
    return { time: value.time, duration: value.duration, at: value.at ?? 0 };
  } catch {
    return null;
  }
}

export function saveWatchProgress(id: string, time: number, duration: number) {
  try {
    if (!Number.isFinite(duration) || duration <= 0) return;
    if (time < RESUME_MIN_SECONDS || time > duration - FINISHED_MARGIN_SECONDS) {
      localStorage.removeItem(PREFIX + id);
      return;
    }
    localStorage.setItem(
      PREFIX + id,
      JSON.stringify({ time: Math.floor(time), duration: Math.floor(duration), at: Date.now() }),
    );
  } catch {
    // Storage full or blocked (private mode): resuming just won't work.
  }
}

export function clearWatchProgress(id: string) {
  try {
    localStorage.removeItem(PREFIX + id);
  } catch {
    // Ignore.
  }
}

export function formatClock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
