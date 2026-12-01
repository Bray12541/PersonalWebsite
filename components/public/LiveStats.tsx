"use client";

import { Cpu, MemoryStick, Monitor } from "lucide-react";
import { useEffect, useState } from "react";

import type { SystemUsage } from "@/lib/system-types";
import { cn, formatBytes } from "@/lib/utils";

type Connection = "connecting" | "live" | "reconnecting" | "offline";

type LiveStatsProps = {
  fallbackLoads: number[];
};

const POLL_INTERVAL_MS = 3_000;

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

function Metric({
  label,
  icon: Icon,
  value,
  detail,
  color,
  unavailable,
}: {
  label: string;
  icon: typeof Cpu;
  value: number | null;
  detail: string;
  color: string;
  unavailable: boolean;
}) {
  const percent = value === null ? 0 : Math.max(0, Math.min(100, value));

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[color:var(--term-muted)]">
        <Icon className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]">
          {label}
        </span>
      </div>
      <p className="mt-2 font-mono text-[23px] font-semibold leading-none tabular-nums tracking-tight text-[color:var(--term-bright)]">
        {value === null ? "--" : value}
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
          className="h-full rounded-[1px] transition-[width] duration-700 ease-out"
          style={{
            width: `${percent}%`,
            backgroundColor: color,
            boxShadow: `0 0 10px ${color}`,
          }}
        />
      </div>
      <p
        className="mt-2 truncate font-mono text-[9px] uppercase tracking-[0.08em] text-[color:var(--term-muted)]"
        title={detail}
      >
        {detail}
      </p>
    </div>
  );
}

export function LiveStats({ fallbackLoads }: LiveStatsProps) {
  const [usage, setUsage] = useState<SystemUsage | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");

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
              <span aria-hidden="true" className="term-accent">
                $
              </span>{" "}
              system_activity
            </p>
            <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
              {"// this_machine"}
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
        />
      </div>
    </div>
  );
}
