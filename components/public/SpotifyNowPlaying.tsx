"use client";

import { useEffect, useRef, useState } from "react";

import {
  NowPlayingView,
  type ListeningTrack,
} from "@/components/public/NowPlayingView";
import type { NowPlayingState } from "@/lib/spotify";

export type LiveNowPlaying = NowPlayingState & { serverNow: number };

type SpotifyNowPlayingProps = {
  initial: LiveNowPlaying;
  saved: ListeningTrack | null;
  /** First of the owner's favourites, for when Spotify has never answered. */
  favorite: ListeningTrack | null;
};

// Track changes show up within a few seconds. The server shares one Spotify
// answer between all visitors (see NOW_PLAYING_TTL_MS), so this stays cheap.
const POLL_INTERVAL_MS = 10_000;

function formatTime(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function timeAgo(playedAt: string, now: number) {
  const diff = now - new Date(playedAt).getTime();
  if (!Number.isFinite(diff) || diff < 60_000) return "just_now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m_ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h_ago`;
  return `${Math.floor(hours / 24)}d_ago`;
}

/** Progress at the moment the server answered, corrected for cache age. */
function progressAtReceipt(state: LiveNowPlaying) {
  if (state.status !== "playing" && state.status !== "paused") return 0;
  const age = state.status === "playing" ? state.serverNow - state.sampledAt : 0;
  return Math.min(state.track.durationMs, state.progressMs + Math.max(0, age));
}

export function SpotifyNowPlaying({ initial, saved, favorite }: SpotifyNowPlayingProps) {
  const [state, setState] = useState(initial);
  // Client time when `state` arrived; null until mounted so the first render
  // matches the server exactly.
  const [receivedAt, setReceivedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const pollRef = useRef<() => void>(() => {});

  // Poll the shared route while the tab is visible.
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let controller: AbortController | null = null;

    setReceivedAt(Date.now());
    setNow(Date.now());

    async function poll() {
      if (document.visibilityState === "hidden" || inFlight) return;

      inFlight = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 6_000);

      try {
        const response = await fetch("/api/now-playing", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;

        const next = (await response.json()) as LiveNowPlaying;
        if (cancelled) return;

        setState(next);
        setReceivedAt(Date.now());
      } catch {
        // Keep the last good answer; the next poll will retry.
      } finally {
        window.clearTimeout(timeout);
        inFlight = false;
      }
    }

    pollRef.current = () => void poll();
    const interval = window.setInterval(poll, POLL_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const playing = state.status === "playing";

  // Advance the clock once a second while a track is playing.
  useEffect(() => {
    if (!playing) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(tick);
  }, [playing]);

  const hasTrack = state.status === "playing" || state.status === "paused";
  const durationMs = hasTrack ? state.track.durationMs : 0;
  const elapsedSinceReceipt =
    playing && receivedAt !== null && now !== null ? now - receivedAt : 0;
  const progressMs = hasTrack
    ? Math.min(durationMs, progressAtReceipt(state) + Math.max(0, elapsedSinceReceipt))
    : 0;
  const finished = playing && durationMs > 0 && progressMs >= durationMs;

  // When the track runs out, ask again shortly so the next song shows up.
  useEffect(() => {
    if (!finished) return;
    const soon = window.setTimeout(() => pollRef.current(), 1_500);
    return () => window.clearTimeout(soon);
  }, [finished, state.sampledAt]);

  if (state.status === "playing" || state.status === "paused") {
    const percent = durationMs > 0 ? (progressMs / durationMs) * 100 : 0;

    return (
      <NowPlayingView
        track={state.track}
        label={playing ? "live_on_spotify" : "paused_on_spotify"}
        active={playing}
        linkLabel="open_in_spotify"
      >
        <div className="spotify-progress mt-5">
          <div
            role="progressbar"
            aria-label={`Playback progress for ${state.track.title}`}
            aria-valuemin={0}
            aria-valuemax={Math.round(durationMs / 1000)}
            aria-valuenow={Math.round(progressMs / 1000)}
            aria-valuetext={`${formatTime(progressMs)} of ${formatTime(durationMs)}`}
            className="spotify-progress-track"
          >
            <span
              className="spotify-progress-fill"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between font-mono text-[10px] tabular-nums text-[color:var(--term-muted)]">
            <span>{formatTime(progressMs)}</span>
            <span>{formatTime(durationMs)}</span>
          </div>
        </div>
      </NowPlayingView>
    );
  }

  if (state.status === "desktop") {
    // From the Spotify app on the owner's PC: no artwork or timeline.
    return (
      <NowPlayingView
        track={state.track}
        label="live_on_spotify"
        active
        linkLabel="find_on_spotify"
      />
    );
  }

  if (state.status === "recent") {
    return (
      <NowPlayingView
        track={state.track}
        label={`last_played · ${timeAgo(state.playedAt, state.serverNow)}`}
        active={false}
        linkLabel="open_in_spotify"
      />
    );
  }

  // Spotify had nothing new to say (idle or rate limited): show the last song
  // it reported, which the server saved, or else a favourite.
  if (!saved && favorite) {
    return <NowPlayingView track={favorite} label="on_repeat" active={false} />;
  }

  return (
    <NowPlayingView
      track={saved}
      label="last_played"
      active={false}
      linkLabel={saved?.url ? "open_in_spotify" : undefined}
    />
  );
}
