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
