import "server-only";

import { z } from "zod";

// Split hosting: when the site runs on another PC (MEDIA_URL set, see
// lib/media.ts), the owner's PC sends what this site used to read from its
// own Windows session: CPU/GPU/RAM, running programs, idle time and the
// Spotify desktop app. deploy/media/media-server.mjs posts it to /api/media
// every few seconds. Only the latest report is kept, in memory; callers match
// it exactly like a local reading, so nothing extra reaches visitors.

/** A report older than this means the owner's PC is off or unreachable. */
const FRESH_MS = 20_000;

const nullableNumber = z.number().finite().nullable();

export const pcReportSchema = z.object({
  system: z
    .object({
      cpu: nullableNumber,
      memory: nullableNumber,
      memoryUsedBytes: z.number().finite(),
      memoryTotalBytes: z.number().finite(),
      gpu: nullableNumber,
      gpuName: z.string().max(120).nullable().default(null),
      gpuMemoryUsedMb: nullableNumber,
      gpuMemoryTotalMb: nullableNumber,
      gpuTemperatureC: nullableNumber,
    })
    .nullable(),
  processes: z
    .array(
      z.object({
        name: z.string().max(260),
        path: z.string().max(1024).nullable(),
        startedAt: nullableNumber,
        hasWindow: z.boolean(),
      }),
    )
    .max(3000)
    .nullable(),
  idleMs: nullableNumber,
  media: z
    .object({
      title: z.string().max(400).optional(),
      artist: z.string().max(400).optional(),
      album: z.string().max(400).optional(),
      status: z.string().max(40).optional(),
      position: z.number().finite().optional(),
      duration: z.number().finite().optional(),
      updated: z.number().finite().optional(),
    })
    .nullable(),
  spotifyWindowTitle: z.string().max(400).nullable(),
});

export type PcReport = z.infer<typeof pcReportSchema>;

type Store = { report: PcReport; at: number } | null;
const holder = globalThis as { __pcReport?: { value: Store } };
const store = (holder.__pcReport ??= { value: null });

export function savePcReport(report: PcReport) {
  store.value = { report, at: Date.now() };
}

/** The owner's PC's latest report while it is fresh, else null. */
export function freshPcReport() {
  const value = store.value;
  return value && Date.now() - value.at < FRESH_MS ? value.report : null;
}

/** Milliseconds since the owner's PC last reported, or null if it never has. */
export function pcReportAgeMs() {
  return store.value ? Date.now() - store.value.at : null;
}

/** The last idle reading, aged by the time since it arrived (stale counts as idle since then). */
export function remoteIdleMs() {
  const value = store.value;
  if (!value || value.report.idleMs === null) return null;
  return value.report.idleMs + (Date.now() - value.at);
}
