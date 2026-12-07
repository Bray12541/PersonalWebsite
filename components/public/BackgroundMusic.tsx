"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ThemeText } from "@/components/public/ThemeText";

type BackgroundMusicProps = {
  src: string;
  title: string | null;
};

const STORAGE_KEY = "bg-music";
const TARGET_VOLUME = 0.35;
const FADE_MS = 1600;

type AudioContextConstructor = typeof AudioContext;

/**
 * Reads the track's loudness while it plays and drives the beat-synced
 * visuals: `--beat` (0–1, bass level) on <html>, the code rain's speed and the
 * hero's visualizer canvas. Returns a function that stops the loop.
 */
function runBeatLoop(analyser: AnalyserNode) {
  const html = document.documentElement;
  const bins = new Uint8Array(analyser.frequencyBinCount);
  let rain: Animation[] = [];
  let rate = 1;
  let level = 0;
  let written = -1;
  let frame = 0;

  const draw = () => {
    frame = requestAnimationFrame(draw);
    analyser.getByteFrequencyData(bins);

    // Bass lives in the first few bins (~40–350 Hz at this FFT size).
    let bass = 0;
    for (let index = 1; index <= 4; index += 1) bass += bins[index] ?? 0;
    const raw = Math.max(0, (bass / (4 * 255) - 0.42) / 0.58);
    level = Math.max(raw, level * 0.9);

    if (Math.abs(level - written) > 0.01) {
      written = level;
      html.style.setProperty("--beat", level.toFixed(3));
    }

    if (rain.length === 0) {
      rain = Array.from(document.querySelectorAll(".terminal-rain-column")).flatMap(
        (column) => column.getAnimations(),
      );
    }
    const nextRate = 1 + level * 2.4;
    if (Math.abs(nextRate - rate) > 0.08) {
      rate = nextRate;
      rain.forEach((animation) => animation.updatePlaybackRate(rate));
    }

    const canvas = document.querySelector<HTMLCanvasElement>("[data-visualizer]");
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.floor(canvas.clientWidth * ratio);
    const height = Math.floor(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.clearRect(0, 0, width, height);
    context.fillStyle = getComputedStyle(canvas).color;
    const bars = 72;
    const gap = 2 * ratio;
    const barWidth = (width - gap * (bars - 1)) / bars;
    for (let bar = 0; bar < bars; bar += 1) {
      // Spread bars over the musical range, weighted toward the lows.
      const bin = Math.floor(1 + Math.pow(bar / bars, 1.7) * 150);
      const value = (bins[bin] ?? 0) / 255;
      const barHeight = Math.max(ratio, value * value * height);
      context.globalAlpha = 0.35 + value * 0.65;
      context.fillRect(bar * (barWidth + gap), height - barHeight, barWidth, barHeight);
    }
    context.globalAlpha = 1;
  };
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    html.style.removeProperty("--beat");
    rain.forEach((animation) => animation.updatePlaybackRate(1));
    const canvas = document.querySelector<HTMLCanvasElement>("[data-visualizer]");
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  };
}

/**
 * Looping background track. Browsers only allow sound after the visitor
 * interacts, so it tries once on load and otherwise starts on the first click,
 * tap or key press anywhere. Pausing is remembered on this device.
 */
export function BackgroundMusic({ src, title }: BackgroundMusicProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const fadeRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [analyserReady, setAnalyserReady] = useState(false);

  /**
   * Routes the track through an analyser for the beat visuals. Only once the
   * audio context is actually running: a suspended context would silence the
   * track, so without a user gesture we simply skip it and try again later.
   */
  const connectAnalyser = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || analyserRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const Context =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextConstructor })
        .webkitAudioContext;
    if (!Context) return;

    const context = contextRef.current ?? new Context();
    contextRef.current = context;
    try {
      await Promise.race([
        context.resume(),
        new Promise((resolve) => window.setTimeout(resolve, 300)),
      ]);
    } catch {
      return;
    }
    if (context.state !== "running" || analyserRef.current) return;

    try {
      const source = context.createMediaElementSource(audio);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyser.connect(context.destination);
      analyserRef.current = analyser;
      setAnalyserReady(true);
    } catch {
      // Some browsers refuse; the visuals just stay off.
    }
  }, []);

  const fadeIn = useCallback((audio: HTMLAudioElement) => {
    if (fadeRef.current) cancelAnimationFrame(fadeRef.current);
    const start = performance.now();
    audio.volume = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / FADE_MS);
      audio.volume = TARGET_VOLUME * progress;
      if (progress < 1) fadeRef.current = requestAnimationFrame(step);
    };
    fadeRef.current = requestAnimationFrame(step);
  }, []);

  const start = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !audio.paused) return true;
    try {
      audio.volume = 0;
      await audio.play();
      fadeIn(audio);
      void connectAnalyser();
      return true;
    } catch {
      return false;
    }
  }, [fadeIn, connectAnalyser]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    if (localStorage.getItem(STORAGE_KEY) === "off") {
      return () => {
        audio.removeEventListener("play", onPlay);
        audio.removeEventListener("pause", onPause);
      };
    }

    const events = ["pointerdown", "keydown", "touchend"] as const;
    const onFirstInteraction = (event: Event) => {
      // The toggle handles its own clicks.
      if ((event.target as Element | null)?.closest?.("[data-music-toggle]")) return;
      void start().then((ok) => {
        if (ok) detach();
      });
    };
    const detach = () => {
      events.forEach((name) =>
        document.removeEventListener(name, onFirstInteraction, true),
      );
      setWaiting(false);
    };

    void start().then((ok) => {
      if (ok) return;
      setWaiting(true);
      events.forEach((name) =>
        document.addEventListener(name, onFirstInteraction, true),
      );
    });

    return () => {
      detach();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      if (fadeRef.current) cancelAnimationFrame(fadeRef.current);
    };
  }, [start]);

  // Beat visuals run only while the track plays.
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.music = playing ? "on" : "off";
    const analyser = analyserRef.current;
    if (!playing || !analyser || !analyserReady) return;
    return runBeatLoop(analyser);
  }, [playing, analyserReady]);

  // A later click can still hook up the analyser if autoplay skipped it.
  useEffect(() => {
    if (!playing || analyserRef.current) return;
    const retry = () => void connectAnalyser();
    window.addEventListener("pointerdown", retry, { once: true });
    window.addEventListener("keydown", retry, { once: true });
    return () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
    };
  }, [playing, connectAnalyser]);

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.music;
      void contextRef.current?.close();
    };
  }, []);

  async function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      localStorage.removeItem(STORAGE_KEY);
      setWaiting(false);
      await start();
    } else {
      localStorage.setItem(STORAGE_KEY, "off");
      audio.pause();
    }
  }

  const label = title?.trim() || "background_track";

  return (
    <div className="bg-music motion-music" data-playing={playing ? "true" : "false"}>
      <audio ref={audioRef} src={src} loop preload="auto" />
      <button
        type="button"
        data-music-toggle
        onClick={toggle}
        aria-pressed={playing}
        aria-label={playing ? `Pause ${label}` : `Play ${label}`}
        className="bg-music-button"
      >
        {playing ? (
          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Play className="h-3.5 w-3.5 translate-x-px" aria-hidden="true" />
        )}
      </button>
      <span aria-hidden="true" className="bg-music-bars">
        <span />
        <span />
        <span />
        <span />
      </span>
      <span className="bg-music-text">
        <span className="bg-music-prompt">
          <ThemeText
            hacker={playing ? "$ site_music" : waiting ? "$ click_anywhere_to_play" : "$ site_music · paused"}
            bunny={playing ? "🎵 now playing" : waiting ? "🎵 click anywhere to play" : "🎵 paused"}
          />
        </span>
        <span className="bg-music-title">{label}</span>
      </span>
    </div>
  );
}
