export type SystemUsage = {
  cpu: number | null;
  memory: number | null;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  gpu: number | null;
  /** The graphics card's name as the driver reports it, e.g. "NVIDIA GeForce RTX 4060". */
  gpuName: string | null;
  gpuMemoryUsedMb: number | null;
  gpuMemoryTotalMb: number | null;
  gpuTemperatureC: number | null;
  sampledAt: string;
};
