"use client";

import { useEffect, useState } from "react";

import { ThemeText } from "@/components/public/ThemeText";

const HEARTBEAT_MS = 20_000;

/**
 * "3 here now" in the top bar. While the tab is visible it sends a heartbeat
 * to /api/online, which answers with how many people have the site open.
 */
export function OnlineNow() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function beat() {
      if (stopped) return;
      if (document.visibilityState === "visible") {
        try {
          const response = await fetch("/api/online", { method: "POST", cache: "no-store" });
          const data = (await response.json()) as { count?: unknown };
          if (!stopped && typeof data.count === "number") setCount(data.count);
        } catch {
          // Offline for a moment; keep the last number.
        }
      }
      if (!stopped) timer = setTimeout(beat, HEARTBEAT_MS);
    }

    function leave() {
      navigator.sendBeacon?.(
        "/api/online",
        new Blob([JSON.stringify({ leaving: true })], { type: "application/json" }),
      );
    }

    function onVisibility() {
      if (document.visibilityState === "visible") {
        if (timer) clearTimeout(timer);
        void beat();
      }
    }

    void beat();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
    };
  }, []);

  if (count === null || count < 1) return null;

  return (
    <span
      className="online-now flex items-center gap-1.5 text-[color:var(--term-accent)]"
      title={`${count} ${count === 1 ? "person has" : "people have"} the site open right now`}
      aria-live="polite"
    >
      <span aria-hidden="true" className="terminal-led" />
      <ThemeText
        hacker={`${count}_here`}
        bunny={
          count === 1 ? (
            "just you here"
          ) : (
            <>
              {count} here<span className="hidden sm:inline"> now</span>
            </>
          )
        }
      />
    </span>
  );
}
