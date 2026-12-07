"use client";

import { Cpu, MemoryStick, Monitor } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { SystemUsage } from "@/lib/system-types";
import { prefersReducedMotion, useBootDone } from "@/lib/use-boot-done";
import { cn, formatBytes } from "@/lib/utils";
import { SoftText, ThemeText } from "@/components/public/ThemeText";

type Connection = "connecting" | "live" | "reconnecting" | "offline";

type LiveStatsProps = {
  fallbackLoads: number[];
};

const POLL_INTERVAL_MS = 3_000;
/** 20 samples at 3 s each: the graphs show the last minute. */
const HISTORY_LENGTH = 20;

type History = { cpu: number[]; gpu: number[]; memory: number[] };

function pushSample(list: number[], value: number | null) {
  if (value === null) return list;
  const next = [...list, Math.max(0, Math.min(100, value))];
  return next.length > HISTORY_LENGTH ? next.slice(-HISTORY_LENGTH) : next;
}

/**
 * Last-minute line graph under a metric. Points sit in fixed slots from the
 * right, so new samples push the line left like Task Manager.
 */
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const width = 100;
  const height = 26;
  const slot = width / (HISTORY_LENGTH - 1);
  const offset = HISTORY_LENGTH - values.length;
  const points = values.map((value, index) => {
    const x = (offset + index) * slot;
    const y = height - 1 - (value / 100) * (height - 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  return (
    <svg
      className="metric-graph mt-2.5 block h-[26px] w-full"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {[0.25, 0.5, 0.75].map((line) => (
        <line
          key={line}
          x1={0}
          x2={width}
          y1={height * line}
          y2={height * line}
          stroke="var(--term-line)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          strokeDasharray="1 3"
        />
      ))}
      {points.length > 1 ? (
        <>
          <polygon
            points={`${points[0]?.split(",")[0]},${height} ${points.join(" ")} ${width},${height}`}
            fill={color}
            opacity={0.14}
          />
          <polyline
            points={points.join(" ")}
            fill="none"
            stroke={color}
            strokeWidth={1.4}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ filter: `drop-shadow(0 0 3px ${color})` }}
          />
        </>
      ) : null}
    </svg>
  );
}

function gpuDetail(usage: SystemUsage | null) {
  if (!usage) return null;

  const vramUsed = usage.gpuMemoryUsedMb;
  const vramTotal = usage.gpuMemoryTotalMb;
  const parts = [
    vramUsed !== null && vramTotal !== null
      ? `${(vramUsed / 1024).toFixed(1)}/${(vramTotal / 1024).toFixed(0)} GB`
      : null,
    usage.gpuTemperatureC !== null ? `${usage.gpuTemperatureC}°` : null,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" · ") : null;
}

const TWEEN_MS = 900;

/**
 * Counts the shown number toward `target`. The first sweep starts from zero
 * once the boot screen has lifted, staggered by `delay`.
 */
function useCountUp(target: number | null, delay: number) {
  const booted = useBootDone();
  const [shown, setShown] = useState(0);
  const fromRef = useRef(0);
  const sweptRef = useRef(false);

  useEffect(() => {
    if (target === null || !booted) return;
    const goal = Math.max(0, Math.min(100, target));
    if (prefersReducedMotion()) {
      fromRef.current = goal;
      setShown(goal);
      return;
    }
    const from = fromRef.current;
    const wait = sweptRef.current ? 0 : delay;
    sweptRef.current = true;
    let frame = 0;
    const begin = performance.now() + wait;
    const step = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - begin) / TWEEN_MS));
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = from + (goal - from) * eased;
      fromRef.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, booted, delay]);

  return shown;
}

function Metric({
  label,
  icon: Icon,
  value,
  detail,
  color,
  unavailable,
  delay,
  history,
}: {
  label: string;
  icon: typeof Cpu;
  value: number | null;
  detail: string;
  color: string;
  unavailable: boolean;
  delay: number;
  history: number[];
}) {
  const shown = useCountUp(value, delay);
  const percent = value === null ? 0 : shown;

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[color:var(--term-muted)]">
        <Icon className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]">
          {label}
        </span>
      </div>
      <p className="mt-2 font-mono text-[23px] font-semibold leading-none tabular-nums tracking-tight text-[color:var(--term-bright)]">
        {value === null ? "--" : Math.round(shown)}
        <span className="ml-0.5 text-[10px] font-normal text-[color:var(--term-muted)]">
          %
        </span>
      </p>
      <div
        className="term-segmented mt-2.5 h-[4px] overflow-hidden rounded-[1px] bg-[color:var(--accent)]/10"
        role="progressbar"
        aria-label={`${label} usage`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? undefined}
        aria-valuetext={unavailable ? "Unavailable" : undefined}
      >
        <div
          className="h-full rounded-[1px]"
          style={{
            width: `${percent}%`,
            backgroundColor: color,
            boxShadow: `0 0 10px ${color}`,
          }}
        />
      </div>
      <Sparkline values={history} color={color} />
      <p
        className="mt-2 truncate font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--term-muted)]"
        title={detail}
      >
        <SoftText text={detail} />
      </p>
    </div>
  );
}

export function LiveStats({ fallbackLoads }: LiveStatsProps) {
  const [usage, setUsage] = useState<SystemUsage | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [history, setHistory] = useState<History>({ cpu: [], gpu: [], memory: [] });

  useEffect(() => {
    let cancelled = false;
    let failures = 0;
    let inFlight = false;
    let controller: AbortController | null = null;

    async function poll() {
      if (document.visibilityState === "hidden" || inFlight) return;

      inFlight = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 4_000);

      try {
        const response = await fetch("/api/system", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`System metrics ${response.status}`);

        const next = (await response.json()) as SystemUsage;
        if (cancelled) return;

        setUsage(next);
        setHistory((previous) => ({
          cpu: pushSample(previous.cpu, next.cpu),
          gpu: pushSample(previous.gpu, next.gpu),
          memory: pushSample(previous.memory, next.memory),
        }));
        setConnection("live");
        failures = 0;
      } catch {
        if (cancelled) return;
        failures += 1;
        if (failures >= 2) setConnection("offline");
        else setConnection("reconnecting");
      } finally {
        window.clearTimeout(timeout);
        inFlight = false;
      }
    }

    const interval = window.setInterval(poll, POLL_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void poll();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    void poll();

    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const sampled = usage !== null;
  const memoryUsed = sampled ? formatBytes(usage.memoryUsedBytes) : null;
  const memoryTotal = sampled ? formatBytes(usage.memoryTotalBytes) : null;
  const memoryFootprint =
    memoryUsed && memoryTotal
      ? `${memoryUsed.replace(/ (GB|MB|TB)$/, "")}/${memoryTotal}`
      : null;
  const gpuFootprint = gpuDetail(usage);

  const live = connection === "live";
  const statusLabel = live
    ? "live"
    : connection === "connecting"
      ? "connecting"
      : connection === "reconnecting"
        ? "reconnecting"
        : "offline";

  const useSavedFallback = connection === "offline" && !usage;
  const fallback = useSavedFallback ? fallbackLoads : [];
  const cpu = usage?.cpu ?? fallback[0] ?? null;
  const gpu = usage?.gpu ?? fallback[1] ?? null;
  const memory = usage?.memory ?? fallback[2] ?? null;

  return (
    <div className="live-panel w-full rounded-[3px] p-4 sm:max-w-[440px] sm:p-5 min-[1180px]:w-[340px] min-[1180px]:max-w-none xl:w-[372px]">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[color:var(--term-line)] bg-[color:var(--accent)]/[0.06] text-[color:var(--term-muted)]"
          >
            <Monitor className="h-3 w-3" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="truncate font-mono text-[9px] uppercase tracking-[0.18em] text-[color:var(--term-bright)]">
              <ThemeText
                hacker={
                  <>
                    <span aria-hidden="true" className="term-accent">
                      $
                    </span>{" "}
                    system_activity
                  </>
                }
                bunny="💻 My PC right now"
              />
            </p>
            <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
              <ThemeText hacker="// this_machine" bunny="how hard it's working" />
            </p>
          </div>
        </div>

        <span
          aria-live="polite"
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em]",
            live
              ? "text-[color:var(--accent)]"
              : connection === "offline"
                ? "text-amber-300/80"
                : "text-[color:var(--term-muted)]",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              live
                ? "live-pulse bg-[var(--accent)]"
                : connection === "offline"
                  ? "bg-amber-300"
                  : "bg-[color:var(--term-faint)]",
            )}
          />
          {statusLabel}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-5">
        <Metric
          label="CPU"
          icon={Cpu}
          value={cpu}
          detail={
            live
              ? "sample.live"
              : sampled
                ? "sample.cached"
                : useSavedFallback
                  ? "sample.fallback"
                  : "awaiting"
          }
          color="var(--accent)"
          unavailable={cpu === null}
          delay={0}
          history={history.cpu}
        />
        <Metric
          label="GPU"
          icon={Monitor}
          value={gpu}
          detail={
            gpuFootprint ??
            (sampled
              ? "util.unavailable"
              : useSavedFallback
                ? "sample.fallback"
                : "awaiting")
          }
          color="color-mix(in srgb, var(--accent) 58%, #e6fff0)"
          unavailable={gpu === null}
          delay={150}
          history={history.gpu}
        />
        <Metric
          label="RAM"
          icon={MemoryStick}
          value={memory}
          detail={
            memoryFootprint ??
            (sampled
              ? "mem.unavailable"
              : useSavedFallback
                ? "sample.fallback"
                : "awaiting")
          }
          color="color-mix(in srgb, var(--accent) 76%, #8fa89a)"
          unavailable={memory === null}
          delay={300}
          history={history.memory}
        />
      </div>
    </div>
  );
}
