"use client";

import { useEffect, useState } from "react";

import {
  compactBoardName,
  compactCpuName,
  compactOsName,
} from "@/lib/format";
import type { SystemSpecs, SystemUsage } from "@/lib/system";
import { cn, formatBytes } from "@/lib/utils";

type SystemPanelProps = {
  specs: SystemSpecs;
  initialUsage: SystemUsage;
};

function gpuMemory(mb: number | null) {
  if (mb === null) return null;
  return `${(mb / 1024).toFixed(1)} GB`;
}

function Metric({
  label,
  value,
  detail,
  color,
}: {
  label: string;
  value: number | null;
  detail: string;
  color: string;
}) {
  const percent = value === null ? 0 : Math.max(0, Math.min(100, value));

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="label-mono">{label}</span>
        <span className="font-mono text-2xl leading-none tabular-nums text-white/90">
          {value === null ? "—" : value}
          <span className="ml-0.5 text-[11px] text-white/30">%</span>
        </span>
      </div>
      <div
        className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? undefined}
        aria-label={`${label} usage`}
      >
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out"
          style={{ width: `${percent}%`, backgroundColor: color }}
        />
      </div>
      <p className="mt-2.5 truncate text-[11px] text-white/45" title={detail}>
        {detail}
      </p>
    </div>
  );
}

function Spec({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="bg-[#07080d] px-5 py-4 sm:px-6">
      <p className="label-mono">{label}</p>
      <p
        className="mt-1.5 truncate text-[13px] font-medium text-white/85"
        title={value}
      >
        {value}
      </p>
      {detail ? (
        <p className="mt-0.5 truncate text-[11px] text-white/40" title={detail}>
          {detail}
        </p>
      ) : null}
    </div>
  );
}

export function SystemPanel({ specs, initialUsage }: SystemPanelProps) {
  const [usage, setUsage] = useState(initialUsage);
  const [live, setLive] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let failures = 0;

    async function poll() {
      if (document.visibilityState === "hidden") return;

      try {
        const response = await fetch("/api/system", {
          cache: "no-store",
          signal: AbortSignal.timeout(4_000),
        });
        if (!response.ok) throw new Error(`System metrics ${response.status}`);

        const next = (await response.json()) as SystemUsage;
        if (cancelled) return;
        setUsage(next);
        setLive(true);
        failures = 0;
      } catch {
        if (cancelled) return;
        failures += 1;
        if (failures >= 2) setLive(false);
      }
    }

    const interval = window.setInterval(poll, 2_500);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void poll();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    void poll();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const memoryUsed = formatBytes(usage.memoryUsedBytes);
  const memoryTotal = formatBytes(usage.memoryTotalBytes);
  const vramUsed = gpuMemory(usage.gpuMemoryUsedMb);
  const vramTotal = gpuMemory(usage.gpuMemoryTotalMb);

  const cpuName = compactCpuName(specs.cpu.model);
  const boardName = compactBoardName(specs.board);
  const osName = compactOsName(specs.os);

  const cpuDetail = `${specs.cpu.cores} cores · ${specs.cpu.threads} threads`;
  const cpuSpecDetail = `${specs.cpu.cores}C / ${specs.cpu.threads}T${
    specs.cpu.baseGhz ? ` · ${specs.cpu.baseGhz} GHz` : ""
  }`;

  const gpuDetail = [
    vramUsed && vramTotal ? `${vramUsed} / ${vramTotal} VRAM` : null,
    usage.gpuTemperatureC !== null ? `${usage.gpuTemperatureC}°C` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const memoryDetail = [
    specs.memory.speedMhz ? `${specs.memory.speedMhz} MT/s` : null,
    specs.memory.modules
      ? `${specs.memory.modules} ${specs.memory.modules === 1 ? "module" : "modules"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const gpuSpecDetail = specs.gpu?.memoryMb
    ? `${gpuMemory(specs.gpu.memoryMb)} VRAM`
    : undefined;

  return (
    <section className="mt-14 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02] backdrop-blur-xl sm:mt-16">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <h2 className="font-mono text-[10px] font-normal uppercase tracking-[0.3em] text-white/45">
            System
          </h2>
          <span aria-hidden="true" className="h-px w-7 bg-white/10" />
          <span className="text-[11px] text-white/40">
            Live from this machine
          </span>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.22em]",
            live ? "text-[#c8f751]" : "text-amber-300",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              live ? "animate-pulse bg-[#c8f751]" : "bg-amber-300",
            )}
          />
          {live ? "Live" : "Reconnecting"}
        </span>
      </header>

      <div className="grid gap-7 px-5 py-6 sm:grid-cols-3 sm:gap-8 sm:px-7 sm:py-7">
        <Metric
          label="CPU"
          value={usage.cpu}
          detail={cpuDetail}
          color="var(--accent)"
        />
        <Metric
          label="RAM"
          value={usage.memory}
          detail={`${memoryUsed} of ${memoryTotal}`}
          color="#22d3ee"
        />
        <Metric
          label="GPU"
          value={usage.gpu}
          detail={gpuDetail || (specs.gpu ? specs.gpu.name : "Telemetry unavailable")}
          color="#c8f751"
        />
      </div>

      <div className="grid gap-px border-t border-white/[0.06] bg-white/[0.06] sm:grid-cols-2 lg:grid-cols-4">
        <Spec label="Processor" value={cpuName} detail={cpuSpecDetail} />
        <Spec
          label="Graphics"
          value={specs.gpu?.name ?? "Not detected"}
          detail={gpuSpecDetail}
        />
        <Spec
          label="Memory"
          value={`${formatBytes(specs.memory.totalBytes, 0)} RAM`}
          detail={memoryDetail || undefined}
        />
        <Spec
          label="System"
          value={osName}
          detail={boardName ?? undefined}
        />
      </div>
    </section>
  );
}
