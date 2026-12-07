"use client";

import { useSyncExternalStore } from "react";

import { SoftText } from "@/components/public/ThemeText";

// Live "watching now" counts for Movies & more. One shared poller of
// /movies/watching feeds every badge on the page; it only runs while
// something is mounted and the tab is visible.

type Counts = { counts: Record<string, number>; watch: number; sis: number | null };

const POLL_MS = 15_000;

let state: Counts | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

async function refresh() {
  if (document.visibilityState === "hidden") return;
  try {
    const response = await fetch("/movies/watching", { cache: "no-store" });
    if (!response.ok) return;
    state = (await response.json()) as Counts;
    for (const listener of listeners) listener();
  } catch {
    // Offline or restarting: keep the last counts.
  }
}

function onVisible() {
  if (document.visibilityState === "visible") void refresh();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    void refresh();
    timer = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisible);
    }
  };
}

function useCounts() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => null,
  );
}

/** "● 2 watching" on a movie card, only while someone is playing it. */
export function WatchingBadge({ id }: { id: string }) {
  const count = useCounts()?.counts[id] ?? 0;
  if (count === 0) return null;
  return (
    <span className="absolute left-2 top-2 flex items-center gap-1.5 rounded-sm bg-[#010402]/80 px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent)]">
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] shadow-[0_0_6px_var(--accent)] motion-safe:animate-pulse"
      />
      {count} watching
    </span>
  );
}

/** The tab's total: "// 3 watching now" or "// nobody watching right now". */
export function WatchingSummary({ tab }: { tab: "watch" | "sis" }) {
  const data = useCounts();
  const total = data ? (tab === "sis" ? data.sis : data.watch) : null;
  if (total === null) return <span aria-hidden="true" />;
  return (
    <span aria-live="polite" className="flex items-center gap-1.5">
      {total > 0 ? (
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] shadow-[0_0_6px_var(--accent)] motion-safe:animate-pulse"
        />
      ) : null}
      <span className={total > 0 ? "text-[var(--accent)]" : undefined}>
        <SoftText
          text={
            total > 0
              ? `// ${total} ${total === 1 ? "person" : "people"} watching now`
              : "// nobody watching right now"
          }
        />
      </span>
    </span>
  );
}
