import "server-only";

import { execFile } from "node:child_process";
import os from "node:os";
import { promisify } from "node:util";

import { clamp } from "@/lib/utils";

const execFileAsync = promisify(execFile);
const isWindows = process.platform === "win32";

export type SystemSpecs = {
  cpu: {
    model: string;
    cores: number;
    threads: number;
    baseGhz: number | null;
  };
  memory: {
    totalBytes: number;
    speedMhz: number | null;
    modules: number | null;
  };
  gpu: {
    name: string;
    memoryMb: number | null;
  } | null;
  os: string;
  board: string | null;
};

export type SystemUsage = {
  cpu: number | null;
  memory: number | null;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  gpu: number | null;
  gpuMemoryUsedMb: number | null;
  gpuMemoryTotalMb: number | null;
  gpuTemperatureC: number | null;
  sampledAt: string;
};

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

// ---------------------------------------------------------------------------
// Specs
// ---------------------------------------------------------------------------

type WindowsSpecs = {
  cpuName?: string;
  cores?: number;
  threads?: number;
  clock?: number;
  gpuNames?: string[];
  osName?: string;
  ramSpeed?: number;
  ramModules?: number;
  board?: string;
};

const WINDOWS_SPECS_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$gpus = Get-CimInstance Win32_VideoController
$operatingSystem = Get-CimInstance Win32_OperatingSystem
$memory = Get-CimInstance Win32_PhysicalMemory
$board = Get-CimInstance Win32_BaseBoard | Select-Object -First 1
[pscustomobject]@{
  cpuName = $cpu.Name
  cores = $cpu.NumberOfCores
  threads = $cpu.NumberOfLogicalProcessors
  clock = $cpu.MaxClockSpeed
  gpuNames = @($gpus | ForEach-Object { $_.Name })
  osName = $operatingSystem.Caption
  ramSpeed = ($memory | Select-Object -First 1).Speed
  ramModules = @($memory).Count
  board = "$($board.Manufacturer) $($board.Product)".Trim()
} | ConvertTo-Json -Compress
`.trim();

async function readWindowsSpecs(): Promise<WindowsSpecs | null> {
  if (!isWindows) return null;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", WINDOWS_SPECS_SCRIPT],
      { timeout: 8_000, windowsHide: true, maxBuffer: 1024 * 1024 },
    );
    const parsed = JSON.parse(stdout.trim()) as WindowsSpecs;
    return parsed;
  } catch (error) {
    console.warn("Could not read Windows hardware details", error);
    return null;
  }
}

type NvidiaInfo = {
  name: string;
  memoryMb: number | null;
  utilization: number | null;
  usedMb: number | null;
  temperatureC: number | null;
};

async function readNvidiaSmi(
  fields: string,
): Promise<NvidiaInfo | null> {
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

function chooseGpuName(names: string[] | undefined) {
  const cleaned = (names ?? [])
    .map((name) => name.trim())
    .filter(
      (name) =>
        name.length > 0 &&
        !/microsoft basic|remote display|virtual display/i.test(name),
    );

  return (
    cleaned.find((name) => /nvidia|geforce|radeon|arc/i.test(name)) ??
    cleaned[0] ??
    null
  );
}

let specsPromise: Promise<SystemSpecs> | null = null;

async function detectSpecs(): Promise<SystemSpecs> {
  const cpus = os.cpus();
  const threads = Math.max(1, cpus.length);
  const fallbackCpu = cpus[0]?.model?.trim() || "Unknown processor";
  const windows = await readWindowsSpecs();
  const nvidia = await readNvidiaSmi("name,memory.total");

  const cpuModel = windows?.cpuName?.trim() || fallbackCpu;
  const cores = Number(windows?.cores);
  const logical = Number(windows?.threads);
  const clock = Number(windows?.clock);

  const gpuName =
    nvidia?.name ||
    chooseGpuName(windows?.gpuNames) ||
    null;

  return {
    cpu: {
      model: cpuModel.replace(/\s+/g, " ").trim(),
      cores: Number.isFinite(cores) && cores > 0 ? cores : threads,
      threads: Number.isFinite(logical) && logical > 0 ? logical : threads,
      baseGhz:
        Number.isFinite(clock) && clock > 0
          ? Math.round((clock / 1000) * 10) / 10
          : null,
    },
    memory: {
      totalBytes: os.totalmem(),
      speedMhz:
        Number.isFinite(Number(windows?.ramSpeed)) && Number(windows?.ramSpeed) > 0
          ? Number(windows?.ramSpeed)
          : null,
      modules:
        Number.isFinite(Number(windows?.ramModules)) &&
        Number(windows?.ramModules) > 0
          ? Number(windows?.ramModules)
          : null,
    },
    gpu: gpuName
      ? {
          name: gpuName,
          memoryMb: nvidia?.memoryMb ?? null,
        }
      : null,
    os:
      windows?.osName?.trim() ||
      `${os.type()} ${os.release()}`.trim(),
    board: windows?.board?.trim() || null,
  };
}

export function getSystemSpecs() {
  if (!specsPromise) {
    specsPromise = detectSpecs().catch((error) => {
      console.warn("Hardware detection failed", error);
      return {
        cpu: {
          model: os.cpus()[0]?.model?.trim() || "Unknown processor",
          cores: os.cpus().length,
          threads: os.cpus().length,
          baseGhz: null,
        },
        memory: { totalBytes: os.totalmem(), speedMhz: null, modules: null },
        gpu: null,
        os: `${os.type()} ${os.release()}`.trim(),
        board: null,
      } satisfies SystemSpecs;
    });
  }

  return specsPromise;
}

// ---------------------------------------------------------------------------
// Live usage
// ---------------------------------------------------------------------------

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
  "gpu" | "gpuMemoryUsedMb" | "gpuMemoryTotalMb" | "gpuTemperatureC"
>;

async function readGpuUsage(): Promise<GpuUsage> {
  const nvidia = await readNvidiaSmi(
    "name,memory.total,utilization.gpu,memory.used,temperature.gpu",
  );

  if (nvidia) {
    return {
      gpu: nvidia.utilization === null ? null : clamp(Math.round(nvidia.utilization), 0, 100),
      gpuMemoryUsedMb: nvidia.usedMb,
      gpuMemoryTotalMb: nvidia.memoryMb,
      gpuTemperatureC:
        nvidia.temperatureC === null ? null : Math.round(nvidia.temperatureC),
    };
  }

  return windowsGpuUsage();
}

let gpuCounterFailures = 0;

async function windowsGpuUsage(): Promise<GpuUsage> {
  const empty: GpuUsage = {
    gpu: null,
    gpuMemoryUsedMb: null,
    gpuMemoryTotalMb: null,
    gpuTemperatureC: null,
  };

  if (!isWindows || gpuCounterFailures >= 2) return empty;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `$samples = (Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples; if ($samples) { [math]::Round((($samples | Measure-Object CookedValue -Sum).Sum), 0) }`,
      ],
      { timeout: 3_000, windowsHide: true, maxBuffer: 1024 * 1024 },
    );

    const value = Number(stdout.trim());
    if (!Number.isFinite(value)) return empty;
    gpuCounterFailures = 0;

    return {
      gpu: clamp(Math.round(value), 0, 100),
      gpuMemoryUsedMb: null,
      gpuMemoryTotalMb: null,
      gpuTemperatureC: null,
    };
  } catch {
    gpuCounterFailures += 1;
    return empty;
  }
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

  const [gpu, totalMemory] = await Promise.all([
    readGpuUsage(),
    Promise.resolve(os.totalmem()),
  ]);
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
