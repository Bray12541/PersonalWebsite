"use client";

/* eslint-disable @next/next/no-img-element */

import { Gamepad2, HardDrive } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import type { GameActivity } from "@/lib/game-activity";

export type LiveGameActivity = GameActivity & { serverNow: number };

export type SavedGame = {
  title: string;
  detail: string;
  coverUrl: string;
} | null;

const POLL_INTERVAL_MS = 10_000;

function formatDuration(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 1) return "just_started";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

/** Icons from the automatic game catalogue are square logos, not box art. */
function isAppIcon(src: string) {
  return src.startsWith("https://cdn.discordapp.com/app-icons/");
}

function Cover({ title, src }: { title: string; src: string | null }) {
  const initial = title.trim().charAt(0).toUpperCase() || "G";

  if (src && isAppIcon(src)) {
    return (
      <div className="term-media relative flex h-[88px] w-[88px] shrink-0 items-center justify-center overflow-hidden bg-[#010402] p-2">
        <img
          src={src}
          alt={`${title} icon`}
          className="h-full w-full rounded-md object-contain"
        />
      </div>
    );
  }

  return (
    <div className="term-media relative h-[108px] w-[82px] shrink-0 overflow-hidden">
      {src ? (
        <img
          src={src}
          alt={`Cover for ${title}`}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[var(--accent)]/[0.06] font-mono text-[28px] font-semibold text-[color:var(--term-bright)]/70">
          {initial}
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#010402]/85 via-transparent to-transparent" />
      {src ? (
        <span className="absolute bottom-1.5 left-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[color:var(--term-bright)]">
          {initial}
        </span>
      ) : null}
    </div>
  );
}

export function LiveGameCard({
  initial,
  saved,
}: {
  initial: LiveGameActivity;
  saved: SavedGame;
}) {
  const [state, setState] = useState(initial);
  // Offset between this browser's clock and the server's, so durations are
  // right even when the visitor's clock is off. Null until mounted so the
  // first render matches the server exactly.
  const [skew, setSkew] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    setSkew(Date.now() - initial.serverNow);
    setNow(Date.now());

    async function poll() {
      if (document.visibilityState === "hidden" || inFlight) return;
      inFlight = true;
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 6_000);

      try {
        const response = await fetch("/api/now-gaming", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const next = (await response.json()) as LiveGameActivity;
        if (cancelled) return;
        setState(next);
        setSkew(Date.now() - next.serverNow);
        setNow(Date.now());
      } catch {
        // Keep the last good answer; the next poll retries.
      } finally {
        window.clearTimeout(timeout);
        inFlight = false;
      }
    }

    const interval = window.setInterval(poll, POLL_INTERVAL_MS);
    const clock = window.setInterval(() => setNow(Date.now()), 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [initial.serverNow]);

  const serverNow =
    now !== null && skew !== null ? now - skew : state.serverNow;

  let label: string;
  let body: ReactNode;

  // Only a game that is running right now is shown; otherwise the card says
  // nothing is playing (no saved favourite, no "last session").
  if (state.status === "playing") {
    const playing = true;
    const cover =
      state.coverUrl ??
      (saved && saved.title.toLowerCase() === state.title.toLowerCase()
        ? saved.coverUrl
        : null);
    label = "// live_on_this_pc";

    body = (
      <div className="mt-4 flex min-w-0 flex-1 items-center gap-4">
        <Cover title={state.title} src={cover} />
        <div className="min-w-0">
          <p className="line-clamp-2 text-[15px] font-semibold leading-tight text-[color:var(--term-bright)]">
            {state.title}
          </p>
          <p className="mt-2 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
            {playing ? (
              <span aria-hidden="true" className="terminal-led h-1.5 w-1.5" />
            ) : null}
            {playing
              ? `playing_now · ${formatDuration(serverNow - state.startedAt)}`
              : null}
          </p>
          {saved && saved.title.toLowerCase() === state.title.toLowerCase() ? (
            <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-[color:var(--term-body)]">
              {saved.detail}
            </p>
          ) : null}
        </div>
      </div>
    );
  } else {
    label = "// idle";
    body = (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-5 text-center">
        <HardDrive
          className="h-5 w-5 text-[var(--accent)]/25"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <p className="mt-2 font-mono text-[10px] text-[color:var(--term-muted)]">
          nothing_playing
        </p>
      </div>
    );
  }

  return (
    <section
      id="gaming"
      aria-live="polite"
      className="dashboard-card motion-lift flex min-h-[180px] flex-col overflow-hidden p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <Gamepad2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              in_rotation
            </h2>
            <p className="term-label mt-1">{label}</p>
          </div>
        </div>
      </div>
      {body}
    </section>
  );
}
