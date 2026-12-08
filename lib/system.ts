import "server-only";

import { execFile } from "node:child_process";
import os from "node:os";
import { promisify } from "node:util";

import type { SystemUsage } from "@/lib/system-types";
import { mediaRemote } from "@/lib/media";
import { freshPcReport } from "@/lib/pc-report";
import { clamp } from "@/lib/utils";

export type { SystemUsage } from "@/lib/system-types";

const execFileAsync = promisify(execFile);
const isWindows = process.platform === "win32";

type CpuTicks = { idle: number; total: number };

function readCpuTicks(): CpuTicks {
  let idle = 0;
  let total = 0;

  for (const cpu of os.cpus()) {
    const times = cpu.times;
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }

  return { idle, total };
}

let previousTicks: CpuTicks | null = null;
let previousTicksAt = 0;
let lastCpuPercent: number | null = null;

// A delta measured across a long idle gap is an average over that whole gap,
// not current load. Treat a sample older than one poll interval as stale and
// take a fresh pair instead.
const MAX_SAMPLE_AGE_MS = 2_500;

function sampleCpu() {
  const ticks = readCpuTicks();
  const sampledAt = Date.now();
  const previous = previousTicks;
  const previousAt = previousTicksAt;

  previousTicks = ticks;
  previousTicksAt = sampledAt;

  if (!previous || sampledAt - previousAt > MAX_SAMPLE_AGE_MS) {
    return null;
  }

  const total = ticks.total - previous.total;
  const idle = ticks.idle - previous.idle;

  if (total > 0) {
    lastCpuPercent = clamp(Math.round(100 * (1 - idle / total)), 0, 100);
  }

  return lastCpuPercent;
}

type GpuUsage = Pick<
  SystemUsage,
  "gpu" | "gpuName" | "gpuMemoryUsedMb" | "gpuMemoryTotalMb" | "gpuTemperatureC"
>;

type NvidiaInfo = {
  name: string;
  memoryMb: number | null;
  utilization: number | null;
  usedMb: number | null;
  temperatureC: number | null;
};

async function readNvidiaSmi(fields: string): Promise<NvidiaInfo | null> {
  try {
    const { stdout } = await execFileAsync(
      "nvidia-smi",
      [`--query-gpu=${fields}`, "--format=csv,noheader,nounits"],
      { timeout: 2_500, windowsHide: true, maxBuffer: 1024 * 1024 },
    );

    const line = stdout
      .split(/\r?\n/)
      .map((value) => value.trim())
      .find(Boolean);
    if (!line) return null;

    const values = line.split(",").map((value) => value.trim());
    const number = (index: number) => {
      const parsed = Number(values[index]);
      return Number.isFinite(parsed) ? parsed : null;
    };

    return {
      name: values[0] ?? "NVIDIA GPU",
      memoryMb: number(1),
      utilization: number(2),
      usedMb: number(3),
      temperatureC: number(4),
    };
  } catch {
    return null;
  }
}

const EMPTY_GPU: GpuUsage = {
  gpu: null,
  gpuName: null,
  gpuMemoryUsedMb: null,
  gpuMemoryTotalMb: null,
  gpuTemperatureC: null,
};

let gpuCounterFailures = 0;

async function windowsGpuUsage(): Promise<GpuUsage> {
  if (!isWindows || gpuCounterFailures >= 2) return EMPTY_GPU;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$samples = (Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples; if ($samples) { [math]::Round((($samples | Measure-Object CookedValue -Sum).Sum), 0) }",
      ],
      { timeout: 3_000, windowsHide: true, maxBuffer: 1024 * 1024 },
    );

    const value = Number(stdout.trim());
    if (!Number.isFinite(value)) return EMPTY_GPU;

    gpuCounterFailures = 0;

    return {
      gpu: clamp(Math.round(value), 0, 100),
      gpuName: null,
      gpuMemoryUsedMb: null,
      gpuMemoryTotalMb: null,
      gpuTemperatureC: null,
    };
  } catch {
    gpuCounterFailures += 1;
    return EMPTY_GPU;
  }
}

async function readGpuUsage(): Promise<GpuUsage> {
  const nvidia = await readNvidiaSmi(
    "name,memory.total,utilization.gpu,memory.used,temperature.gpu",
  );

  if (nvidia) {
    return {
      gpu:
        nvidia.utilization === null
          ? null
          : clamp(Math.round(nvidia.utilization), 0, 100),
      gpuName: nvidia.name || null,
      gpuMemoryUsedMb: nvidia.usedMb,
      gpuMemoryTotalMb: nvidia.memoryMb,
      gpuTemperatureC:
        nvidia.temperatureC === null ? null : Math.round(nvidia.temperatureC),
    };
  }

  return windowsGpuUsage();
}

let cachedUsage: { at: number; value: SystemUsage } | null = null;
let inflightUsage: Promise<SystemUsage> | null = null;
const USAGE_TTL_MS = 2_500;

async function collectUsage(): Promise<SystemUsage> {
  let cpu = sampleCpu();

  if (cpu === null) {
    await new Promise((resolve) => setTimeout(resolve, 160));
    cpu = sampleCpu();
  }

  const gpu = await readGpuUsage();
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedMemory = Math.max(0, totalMemory - freeMemory);

  return {
    cpu,
    memory:
      totalMemory > 0
        ? clamp(Math.round((usedMemory / totalMemory) * 100), 0, 100)
        : null,
    memoryUsedBytes: usedMemory,
    memoryTotalBytes: totalMemory,
    ...gpu,
    sampledAt: new Date().toISOString(),
  };
}

export async function getSystemUsage(): Promise<SystemUsage> {
  // Split hosting: show the owner's PC, not the one serving the site.
  if (mediaRemote()) {
    const system = freshPcReport()?.system;
    return system
      ? { ...system, sampledAt: new Date().toISOString() }
      : {
          cpu: null, memory: null, memoryUsedBytes: 0, memoryTotalBytes: 0, gpu: null, gpuName: null,
          gpuMemoryUsedMb: null, gpuMemoryTotalMb: null, gpuTemperatureC: null,
          sampledAt: new Date().toISOString(),
        };
  }
  if (cachedUsage && Date.now() - cachedUsage.at < USAGE_TTL_MS) {
    return cachedUsage.value;
  }

  if (inflightUsage) return inflightUsage;

  inflightUsage = collectUsage()
    .then((value) => {
      cachedUsage = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      inflightUsage = null;
    });

  return inflightUsage;
}
