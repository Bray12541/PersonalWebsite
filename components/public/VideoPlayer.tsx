"use client";

import { useEffect, useRef, useState } from "react";

import {
  clearWatchProgress,
  formatClock,
  readWatchProgress,
  saveWatchProgress,
} from "@/lib/watch-progress";
import { ThemeText } from "@/components/public/ThemeText";

const SAVE_EVERY_MS = 5_000;
const HEARTBEAT_MS = 20_000;

/**
 * The Movies & more player. Remembers where this visitor stopped (in their
 * browser only) and picks up from there next time.
 */
export function VideoPlayer({
  id,
  src,
  type,
  poster,
}: {
  id: string;
  src: string;
  type: string;
  poster?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [resumedAt, setResumedAt] = useState<number | null>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let lastSave = 0;

    const save = () => saveWatchProgress(id, video.currentTime, video.duration);

    const resume = () => {
      const saved = readWatchProgress(id);
      if (!saved || saved.time >= video.duration - 5) return;
      video.currentTime = saved.time;
      setResumedAt(saved.time);
    };

    const onTime = () => {
      if (Date.now() - lastSave < SAVE_EVERY_MS) return;
      lastSave = Date.now();
      save();
    };
    const onEnded = () => clearWatchProgress(id);
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };

    // "Watching now" heartbeat: counts only while the video is playing.
    let beat: ReturnType<typeof setInterval> | null = null;
    const ping = (playing: boolean) => {
      fetch("/movies/watching", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          playing,
          time: video.currentTime,
          duration: Number.isFinite(video.duration) ? video.duration : null,
        }),
        keepalive: !playing,
      }).catch(() => {});
    };
    const startBeat = () => {
      if (beat) return;
      ping(true);
      beat = setInterval(() => ping(true), HEARTBEAT_MS);
    };
    const stopBeat = () => {
      if (!beat) return;
      clearInterval(beat);
      beat = null;
      ping(false);
    };
    const onPagehide = () => {
      save();
      stopBeat();
    };

    if (video.readyState >= 1) resume();
    else video.addEventListener("loadedmetadata", resume, { once: true });
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("pause", save);
    video.addEventListener("seeked", save);
    video.addEventListener("ended", onEnded);
    video.addEventListener("playing", startBeat);
    video.addEventListener("pause", stopBeat);
    video.addEventListener("ended", stopBeat);
    window.addEventListener("pagehide", onPagehide);
    document.addEventListener("visibilitychange", onHide);
    if (!video.paused) startBeat();

    return () => {
      save();
      stopBeat();
      video.removeEventListener("playing", startBeat);
      video.removeEventListener("pause", stopBeat);
      video.removeEventListener("ended", stopBeat);
      window.removeEventListener("pagehide", onPagehide);
      video.removeEventListener("loadedmetadata", resume);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("pause", save);
      video.removeEventListener("seeked", save);
      video.removeEventListener("ended", onEnded);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [id]);

  function startOver() {
    const video = ref.current;
    if (!video) return;
    video.currentTime = 0;
    clearWatchProgress(id);
    setResumedAt(null);
    void video.play().catch(() => {});
  }

  return (
    <div className="relative">
      <video
        ref={ref}
        controls
        playsInline
        preload="metadata"
        poster={poster}
        className="aspect-video w-full bg-black"
      >
        <source src={src} type={type} />
        Your browser can&apos;t play this video.
      </video>
      {resumedAt !== null ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[color:var(--term-line)] px-5 py-2 font-mono text-[11px] text-[color:var(--term-muted)] sm:px-6">
          <span>
            <span aria-hidden="true" className="t-hacker">&gt; </span>
            resumed_at {formatClock(resumedAt)}
          </span>
          <button
            type="button"
            onClick={startOver}
            className="text-[color:var(--accent)] underline-offset-4 hover:underline"
          >
            <ThemeText hacker="start_over" bunny="Start over" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** A thin "watched so far" bar for a Movies card; renders nothing if unwatched. */
export function WatchProgressBar({ id }: { id: string }) {
  const [percent, setPercent] = useState<number | null>(null);

  useEffect(() => {
    const saved = readWatchProgress(id);
    setPercent(saved ? Math.min(100, (saved.time / saved.duration) * 100) : null);
  }, [id]);

  if (percent === null) return null;
  return (
    <div
      className="absolute inset-x-0 bottom-0 h-1 bg-black/60"
      role="progressbar"
      aria-label="Watched so far"
      aria-valuenow={Math.round(percent)}
    >
      <div
        className="h-full bg-[color:var(--accent)]"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
