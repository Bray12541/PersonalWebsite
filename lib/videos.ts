import "server-only";

import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { appendFile, copyFile, mkdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import { readControlSettings } from "@/lib/control";
import { db } from "@/lib/db";
import { MEDIA_UPLOAD_MESSAGE, mediaCommand, mediaRemote } from "@/lib/media";

// Storage, conversion and streaming for the "Movies & more" tab. This is the
// only module that touches VIDEO_DIR. Uploads arrive in chunks (Cloudflare
// rejects single requests over 100 MB), then ffmpeg makes them playable in any
// browser: compatible files are only remuxed, everything else is converted to
// H.264/AAC MP4 (on the NVIDIA encoder when there is one).

/** Each upload request carries at most this much; well under Cloudflare's cap. */
export const CHUNK_BYTES = 16 * 1024 * 1024;
/** Largest single video accepted. */
export const MAX_VIDEO_BYTES = 60 * 1024 * 1024 * 1024;

const NAME_PATTERN = /^[a-f0-9]{32}\.(mp4|webm|jpg)$/;

export function videoDir() {
  const configured = process.env.VIDEO_DIR?.trim();
  return path.resolve(configured || path.join(process.cwd(), "uploads", "videos"));
}

function partPath(id: string) {
  return path.join(videoDir(), "incoming", `${id}.part`);
}

function randomName(extension: "mp4" | "webm" | "jpg") {
  return `${randomBytes(16).toString("hex")}.${extension}`;
}

// ---------------------------------------------------------------------------
// Chunked upload
// ---------------------------------------------------------------------------

export async function stageVideoFile(id: string, source: string) {
  const info = await stat(source);
  if (!info.isFile() || info.size <= 0 || info.size > MAX_VIDEO_BYTES) throw new Error("Video file size is outside the allowed limit.");
  await mkdir(path.dirname(partPath(id)), { recursive: true });
  await copyFile(source, partPath(id));
  return info.size;
}

export async function receivedBytes(id: string) {
  try {
    return (await stat(partPath(id))).size;
  } catch {
    return 0;
  }
}

/**
 * Append one chunk at `offset`. The offset must equal what is already on disk,
 * so a retried chunk is never written twice.
 */
export async function appendChunk(
  id: string,
  offset: number,
  body: ReadableStream<Uint8Array> | null,
  expectedTotal: number,
): Promise<{ ok: true; received: number } | { ok: false; status: number; error: string; received: number }> {
  if (mediaRemote()) return { ok: false, status: 409, error: MEDIA_UPLOAD_MESSAGE, received: 0 };
  const received = await receivedBytes(id);
  if (offset !== received) {
    return { ok: false, status: 409, error: "Offset mismatch", received };
  }
  if (!body) return { ok: false, status: 400, error: "Empty chunk", received };

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > CHUNK_BYTES || received + size > expectedTotal) {
      await reader.cancel();
      return { ok: false, status: 413, error: "Chunk too large", received };
    }
    chunks.push(value);
  }

  await mkdir(path.dirname(partPath(id)), { recursive: true });
  await appendFile(partPath(id), Buffer.concat(chunks));
  return { ok: true, received: received + size };
}

// ---------------------------------------------------------------------------
// Processing
// ---------------------------------------------------------------------------

type Probe = {
  format?: { format_name?: string; duration?: string };
  streams?: {
    codec_type?: string;
    codec_name?: string;
    pix_fmt?: string;
  }[];
};

type Job = { id: string; info: Probe; strategy: Strategy };

// Startup recovery and API requests can load separate bundles in the same
// Next.js process. Keep both on one queue so they share limits and controls.
function createVideoQueue() {
  return {
    converting: new Map<string, ChildProcess>(),
    cancelled: new Set<string>(),
    queued: new Set<string>(),
    lightLane: [] as Job[],
    heavyLane: [] as Job[],
    lightRunning: 0,
    heavyRunning: 0,
  };
}

const host = globalThis as typeof globalThis & { personalVideoQueue?: ReturnType<typeof createVideoQueue> };
const queue = (host.personalVideoQueue ??= createVideoQueue());
const { converting, cancelled, queued, lightLane, heavyLane } = queue;

function run(
  command: string,
  args: string[],
  onStdout?: (text: string) => void,
  videoId?: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    if (videoId) {
      converting.set(videoId, child);
      child.on("close", () => converting.delete(videoId));
    }
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (data: Buffer) => {
      const text = data.toString();
      stdout += text.length > 0 && stdout.length < 1_000_000 ? text : "";
      onStdout?.(text);
    });
    child.stderr.on("data", (data: Buffer) => {
      stderr = (stderr + data.toString()).slice(-4_000);
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

async function probe(file: string): Promise<Probe> {
  const { code, stdout } = await run("ffprobe", [
    "-v", "error",
    "-print_format", "json",
    "-show_format",
    "-show_streams",
    file,
  ]);
  if (code !== 0) throw new Error("This file isn't a video ffmpeg can read.");
  return JSON.parse(stdout) as Probe;
}

let nvencAvailable: boolean | null = null;
async function hasNvenc() {
  if (nvencAvailable !== null) return nvencAvailable;
  try {
    const { stdout } = await run("ffmpeg", ["-hide_banner", "-encoders"]);
    nvencAvailable = stdout.includes("h264_nvenc");
  } catch {
    nvencAvailable = false;
  }
  return nvencAvailable;
}

type Strategy = "remux-mp4" | "audio-mp4" | "transcode";

/**
 * What ffmpeg must do so every browser can play the file. Only "transcode"
 * re-encodes the picture; the others copy it and finish in a minute or two.
 */
function plan(info: Probe): Strategy {
  const container = info.format?.format_name ?? "";
  const video = info.streams?.find((s) => s.codec_type === "video");
  const audio = info.streams?.find((s) => s.codec_type === "audio");
  const audioCodec = audio?.codec_name ?? "";

  if (!video) return "transcode";
  const eightBit = !video.pix_fmt || video.pix_fmt === "yuv420p";

  if (
    container.includes("webm") &&
    ["vp8", "vp9", "av1"].includes(video.codec_name ?? "") &&
    (!audio || ["opus", "vorbis"].includes(audioCodec))
  ) {
    return "transcode";
  }
  if (video.codec_name === "h264" && eightBit) {
    // The picture is fine; only unplayable audio (AC3, DTS, EAC3…) needs work.
    return !audio || ["aac", "mp3"].includes(audioCodec) ? "remux-mp4" : "audio-mp4";
  }
  return "transcode";
}

async function setProgress(id: string, progress: number) {
  await db.video
    .update({ where: { id }, data: { progress: Math.max(0, Math.min(99, progress)) } })
    .catch(() => {});
}

async function processVideo({ id, info, strategy }: Job) {
  const source = partPath(id);
  const directory = videoDir();

  try {
    await db.video.update({
      where: { id },
      data: { status: "processing", progress: 0, error: null },
    });

    const duration = Number(info.format?.duration ?? 0);
    const outName = randomName("mp4");
    const outPath = path.join(directory, outName);

      const gpu = strategy === "transcode" && (await hasNvenc());
      const encoder =
        strategy !== "transcode"
          ? ["-c:v", "copy"]
          : gpu
            ? ["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", "23", "-b:v", "0", "-pix_fmt", "yuv420p"]
            : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p"];
      // Decode on the GPU too when it can (HEVC, 10-bit…); ffmpeg falls back
      // to the CPU by itself for anything the GPU can't decode.
      const decoder = gpu ? ["-hwaccel", "cuda"] : [];
      const audio =
        strategy === "remux-mp4"
          ? ["-c:a", "copy"]
          : ["-c:a", "aac", "-b:a", "192k", "-ac", "2"];

      let lastSaved = 0;
      const { code, stderr } = await run(
        "ffmpeg",
        [
          "-hide_banner", "-y",
          ...decoder,
          "-i", source,
          "-map", "0:v:0", "-map", "0:a:0?",
          ...encoder,
          ...audio,
          "-movflags", "+faststart",
          "-progress", "pipe:1", "-nostats",
          outPath,
        ],
        (text) => {
          const match = /out_time_us=(\d+)/.exec(text);
          if (!match || duration <= 0) return;
          const percent = Math.round(Number(match[1]) / 1e6 / duration * 100);
          if (Date.now() - lastSaved > 3_000) {
            lastSaved = Date.now();
            void setProgress(id, percent);
          }
        },
        id,
      );
      if (code !== 0) {
        await unlink(outPath).catch(() => {});
        if (cancelled.delete(id)) throw new Error(CANCELLED_MESSAGE);
        throw new Error(`Conversion failed: ${stderr.split(/\r?\n/).filter(Boolean).pop() ?? "unknown error"}`);
      }
      await unlink(source).catch(() => {});

    // Poster frame from 10% in (or the first second for short clips).
    const posterName = randomName("jpg");
    const at = duration > 10 ? Math.floor(duration * 0.1) : 0;
    const poster = await run("ffmpeg", [
      "-hide_banner", "-y",
      "-ss", String(at),
      "-i", outPath,
      "-frames:v", "1",
      "-vf", "scale=640:-2",
      "-q:v", "4",
      path.join(directory, posterName),
    ]);

    await db.video.update({
      where: { id },
      data: {
        status: "ready",
        progress: 100,
        fileName: outName,
        posterName: poster.code === 0 ? posterName : null,
        durationSec: duration > 0 ? Math.round(duration) : null,
      },
    });
  } catch (error) {
    await db.video
      .update({
        where: { id },
        data: {
          status: "failed",
          error: (error instanceof Error ? error.message : "Processing failed").slice(0, 300),
        },
      })
      .catch(() => {});
  }
}

/*
 * Two lanes, so quick jobs never wait behind a slow one:
 * - light: copy the picture (remux or audio-only fix); I/O bound,
 *   two at a time.
 * - heavy: two full video encodes can run together, including after restart.
 * Each file is probed as soon as it is queued to decide its lane.
 */
const LIGHT_PARALLEL = 2;
const HEAVY_PARALLEL = 2;

const CANCELLED_MESSAGE = "Cancelled from Personal Control.";

function pump() {
  // Paused from Personal Control: running jobs finish, nothing new starts.
  if (readControlSettings().videoQueuePaused) return;
  while (queue.lightRunning < LIGHT_PARALLEL && lightLane.length > 0) {
    const job = lightLane.shift()!;
    queue.lightRunning += 1;
    void processVideo(job).finally(() => {
      queue.lightRunning -= 1;
      queued.delete(job.id);
      pump();
    });
  }
  while (queue.heavyRunning < HEAVY_PARALLEL && heavyLane.length > 0) {
    const job = heavyLane.shift()!;
    queue.heavyRunning += 1;
    void processVideo(job).finally(() => {
      queue.heavyRunning -= 1;
      queued.delete(job.id);
      pump();
    });
  }
}

async function route(id: string) {
  try {
    const info = await probe(partPath(id));
    const strategy = plan(info);
    (strategy === "transcode" ? heavyLane : lightLane).push({ id, info, strategy });
    pump();
  } catch (error) {
    queued.delete(id);
    await db.video
      .update({
        where: { id },
        data: {
          status: "failed",
          error: (error instanceof Error ? error.message : "Processing failed").slice(0, 300),
        },
      })
      .catch(() => {});
  }
}

export function queueVideo(id: string) {
  // Split hosting: the movie PC converts; ask it to try again.
  if (mediaRemote()) {
    void mediaCommand("retry", { id });
    return;
  }
  if (queued.has(id)) return;
  queued.add(id);
  void route(id);
}

/** Start waiting jobs again after the queue is un-paused. */
export function resumeVideoQueue() {
  pump();
}

/** What the conversion queue is doing, for Personal Control. */
export function videoQueueState() {
  if (mediaRemote()) {
    return { paused: false, converting: [] as string[], waiting: [] as string[] };
  }
  return {
    paused: readControlSettings().videoQueuePaused,
    converting: [...converting.keys()],
    waiting: [...lightLane, ...heavyLane].map((job) => job.id),
  };
}

/**
 * Stop one video's conversion: a waiting job is dropped, a running ffmpeg is
 * killed. The video is marked failed with a note; its upload stays on disk
 * until it is deleted in the admin.
 */
export async function cancelVideoConversion(id: string) {
  if (mediaRemote()) return (await mediaCommand("cancel", { id })).ok;
  let found = false;
  for (const lane of [lightLane, heavyLane]) {
    const index = lane.findIndex((job) => job.id === id);
    if (index >= 0) {
      lane.splice(index, 1);
      queued.delete(id);
      found = true;
    }
  }

  const child = converting.get(id);
  if (child) {
    cancelled.add(id);
    child.kill();
    return true;
  }

  if (found) {
    await db.video
      .update({ where: { id }, data: { status: "failed", error: CANCELLED_MESSAGE } })
      .catch(() => {});
  }
  return found;
}

/** After a restart, pick up anything that was queued or mid-conversion. */
export async function resumeVideoProcessing() {
  if (mediaRemote()) return; // the movie PC resumes its own work
  const pending = await db.video.findMany({
    where: { status: { in: ["queued", "processing"] } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  for (const video of pending) {
    if ((await receivedBytes(video.id)) > 0) queueVideo(video.id);
    else {
      await db.video.update({
        where: { id: video.id },
        data: { status: "failed", error: "The upload was lost during a restart." },
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export async function deleteVideoFiles(video: {
  id: string;
  fileName: string | null;
  posterName: string | null;
}) {
  if (mediaRemote()) {
    const names = [video.fileName, video.posterName].filter((name): name is string => Boolean(name && NAME_PATTERN.test(name)));
    await mediaCommand("delete", { id: video.id, names });
    return;
  }
  const directory = videoDir();
  await unlink(partPath(video.id)).catch(() => {});
  for (const name of [video.fileName, video.posterName]) {
    if (name && NAME_PATTERN.test(name)) {
      await unlink(path.join(directory, name)).catch(() => {});
    }
  }
}

const CONTENT_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  jpg: "image/jpeg",
};

/**
 * Stream a stored file, honouring a Range header so players can seek and
 * load only what they need.
 */
export async function streamVideoFile(name: string, rangeHeader: string | null) {
  const match = NAME_PATTERN.exec(name);
  if (!match) return null;
  const filePath = path.join(videoDir(), name);

  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return null;
  }

  const headers: Record<string, string> = {
    "Content-Type": CONTENT_TYPES[match[1]!] ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=86400",
  };

  const range = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null;
  if (range) {
    let start = range[1] ? Number(range[1]) : NaN;
    let end = range[2] ? Number(range[2]) : NaN;
    if (Number.isNaN(start)) {
      // "bytes=-500": the last 500 bytes.
      start = Math.max(0, size - (Number.isNaN(end) ? 0 : end));
      end = size - 1;
    } else if (Number.isNaN(end) || end >= size) {
      end = size - 1;
    }
    if (start > end || start >= size) {
      return new Response(null, {
        status: 416,
        headers: { ...headers, "Content-Range": `bytes */${size}` },
      });
    }

    const stream = createReadStream(filePath, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }

  const stream = createReadStream(filePath);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: { ...headers, "Content-Length": String(size) },
  });
}

export async function recordVideoView(id: string) {
  await db.video
    .update({ where: { id }, data: { views: { increment: 1 } } })
    .catch(() => {});
}

export function formatDuration(seconds: number | null) {
  if (!seconds || seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}
