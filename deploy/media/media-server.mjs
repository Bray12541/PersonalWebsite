// Movie server for split hosting: the website runs on another PC, the movie
// files stay here. Plain Node 20, no packages. Settings come from media.env
// next to this file:
//
//   SITE_URL=https://braybray.xyz         the website (on the other PC)
//   MEDIA_SECRET=<same value as the site's MEDIA_SECRET>
//   VIDEO_DIR=D:/PersonalVideos           where the movies live
//   PORT=3200                             expose with the tunnel: media.<domain>
//
// What it does:
// - Streams files to visitors, but only with a signed link from the site
//   (the site checks visible / ready / Sis Movies first). Links expire.
// - Watches VIDEO_DIR\inbox (and inbox\sis for Sis Movies): drop a video in,
//   it is registered on the site, converted with ffmpeg to a browser-playable
//   MP4 and reported ready. Failed files stay in VIDEO_DIR\incoming for Retry.
// - Takes signed commands from the site: delete a video's files, cancel or
//   retry a conversion, an app icon.
// - Reports this PC to the site every 3 s (CPU/GPU/RAM, running programs,
//   idle time, Spotify desktop) so the live hero shows this PC. REPORT_PC=0
//   turns that off.
// It listens on 127.0.0.1 only; the tunnel is the way in.

import { spawn } from "node:child_process";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { appendFile, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

function loadEnv(file) {
  const values = {};
  try {
    for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      let value = line.slice(eq + 1).trim();
      if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) value = value.slice(1, -1);
      values[line.slice(0, eq).trim()] = value;
    }
  } catch {}
  return values;
}

const env = { ...loadEnv(path.join(here, "media.env")), ...process.env };
const SITE_URL = (env.SITE_URL ?? "").trim().replace(/\/+$/, "");
const SECRET = (env.MEDIA_SECRET ?? "").trim();
const VIDEO_DIR = path.resolve(env.VIDEO_DIR || "D:/PersonalVideos");
const PORT = Number(env.PORT || 3200);
const INBOX = path.join(VIDEO_DIR, "inbox");
const SIS_INBOX = path.join(INBOX, "sis");
const INCOMING = path.join(VIDEO_DIR, "incoming");
const LOG_FILE = path.join(process.env.LOCALAPPDATA ?? VIDEO_DIR, "Personal", "media-server.log");

if (!/^https?:\/\//.test(SITE_URL) || SECRET.length < 32) {
  console.error("Set SITE_URL and MEDIA_SECRET (32+ characters) in deploy/media/media.env.");
  process.exit(1);
}

const NAME_PATTERN = /^[a-f0-9]{32}\.(mp4|webm|jpg)$/;
const VIDEO_EXTENSIONS = new Set([".mp4", ".mkv", ".avi", ".mov", ".webm", ".m4v", ".wmv", ".flv", ".ts", ".m2ts", ".mpg", ".mpeg", ".3gp"]);
const CONTENT_TYPES = { mp4: "video/mp4", webm: "video/webm", jpg: "image/jpeg" };

async function log(message) {
  const line = `${new Date().toISOString()} ${message}\n`;
  process.stdout.write(line);
  try {
    await mkdir(path.dirname(LOG_FILE), { recursive: true });
    await appendFile(LOG_FILE, line);
  } catch {}
}

const hmac = (text) => createHmac("sha256", SECRET).update(text).digest("base64url");

function safeEqual(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------------------------------------------------------------- the site

async function site(action, data = {}) {
  const body = JSON.stringify({ action, ...data });
  const time = Date.now();
  const response = await fetch(`${SITE_URL}/api/media`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "PersonalMovieServer/1.0",
      "x-media-time": String(time),
      "x-media-signature": hmac(`${time}.${body}`),
    },
    body,
    signal: AbortSignal.timeout(20_000),
  });
  const result = await response.json().catch(() => null);
  if (!result?.ok) throw new Error(result?.error ?? `The site answered ${response.status}`);
  return result;
}

// --------------------------------------------------------------- converting

function run(command, args, onStdout, jobId) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    if (jobId) {
      converting.set(jobId, child);
      child.on("close", () => converting.delete(jobId));
    }
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (data) => {
      const text = data.toString();
      if (stdout.length < 1_000_000) stdout += text;
      onStdout?.(text);
    });
    child.stderr.on("data", (data) => {
      stderr = (stderr + data.toString()).slice(-4000);
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

async function probe(file) {
  const { code, stdout } = await run("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file]);
  if (code !== 0) throw new Error("This file isn't a video ffmpeg can read.");
  return JSON.parse(stdout);
}

let nvenc = null;
async function hasNvenc() {
  if (nvenc !== null) return nvenc;
  try {
    nvenc = (await run("ffmpeg", ["-hide_banner", "-encoders"])).stdout.includes("h264_nvenc");
  } catch {
    nvenc = false;
  }
  return nvenc;
}

/** Same rules as the site used: copy the picture when browsers can play it. */
function plan(info) {
  const container = info.format?.format_name ?? "";
  const video = info.streams?.find((s) => s.codec_type === "video");
  const audio = info.streams?.find((s) => s.codec_type === "audio");
  const audioCodec = audio?.codec_name ?? "";
  if (!video) return "transcode";
  const eightBit = !video.pix_fmt || video.pix_fmt === "yuv420p";
  if (container.includes("webm") && ["vp8", "vp9", "av1"].includes(video.codec_name ?? "") && (!audio || ["opus", "vorbis"].includes(audioCodec))) {
    return "transcode";
  }
  if (video.codec_name === "h264" && eightBit) {
    return !audio || ["aac", "mp3"].includes(audioCodec) ? "remux-mp4" : "audio-mp4";
  }
  return "transcode";
}

const partPath = (id) => path.join(INCOMING, `${id}.part`);
const randomName = (ext) => `${randomBytes(16).toString("hex")}.${ext}`;

const converting = new Map(); // id -> ffmpeg process
const cancelled = new Set();
const queued = new Set();
const lightLane = [];
const heavyLane = [];
let lightRunning = 0;
let heavyRunning = 0;

async function report(id, data) {
  try {
    const result = await site("status", { id, ...data });
    return result.gone === true;
  } catch (error) {
    await log(`couldn't report ${id} (${data.status}): ${error.message}`);
    return false;
  }
}

async function processJob({ id, info, strategy }) {
  const source = partPath(id);
  const duration = Number(info.format?.duration ?? 0);
  const outName = randomName("mp4");
  const outPath = path.join(VIDEO_DIR, outName);
  try {
    if (await report(id, { status: "processing", progress: 0 })) {
      await unlink(source).catch(() => {});
      return;
    }
    await log(`converting ${id} (${strategy})`);
    const gpu = strategy === "transcode" && (await hasNvenc());
    const encoder = strategy !== "transcode"
      ? ["-c:v", "copy"]
      : gpu
        ? ["-c:v", "h264_nvenc", "-preset", "p4", "-rc", "vbr", "-cq", "23", "-b:v", "0", "-pix_fmt", "yuv420p"]
        : ["-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p"];
    const decoder = gpu ? ["-hwaccel", "cuda"] : [];
    const audio = strategy === "remux-mp4" ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "192k", "-ac", "2"];

    let lastSent = 0;
    const { code, stderr } = await run(
      "ffmpeg",
      ["-hide_banner", "-y", ...decoder, "-i", source, "-map", "0:v:0", "-map", "0:a:0?", ...encoder, ...audio,
        "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", outPath],
      (text) => {
        const match = /out_time_us=(\d+)/.exec(text);
        if (!match || duration <= 0 || Date.now() - lastSent < 5000) return;
        lastSent = Date.now();
        const progress = Math.max(0, Math.min(99, Math.round((Number(match[1]) / 1e6 / duration) * 100)));
        void report(id, { status: "processing", progress });
      },
      id,
    );
    if (code !== 0) {
      await unlink(outPath).catch(() => {});
      if (cancelled.delete(id)) throw new Error("Cancelled.");
      throw new Error(`Conversion failed: ${stderr.split(/\r?\n/).filter(Boolean).pop() ?? "unknown error"}`);
    }

    const posterName = randomName("jpg");
    const at = duration > 10 ? Math.floor(duration * 0.1) : 0;
    const poster = await run("ffmpeg", ["-hide_banner", "-y", "-ss", String(at), "-i", outPath, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", path.join(VIDEO_DIR, posterName)]);

    const gone = await report(id, {
      status: "ready",
      progress: 100,
      fileName: outName,
      posterName: poster.code === 0 ? posterName : null,
      durationSec: duration > 0 ? Math.round(duration) : null,
    });
    if (gone) {
      await unlink(outPath).catch(() => {});
      await unlink(path.join(VIDEO_DIR, posterName)).catch(() => {});
    }
    await unlink(source).catch(() => {});
    await unlink(path.join(INCOMING, `${id}.json`)).catch(() => {});
    await log(`ready ${id}`);
  } catch (error) {
    await log(`failed ${id}: ${error.message}`);
    await report(id, { status: "failed", error: String(error.message).slice(0, 300) });
  }
}

function pump() {
  while (lightRunning < 2 && lightLane.length > 0) {
    const job = lightLane.shift();
    lightRunning += 1;
    void processJob(job).finally(() => { lightRunning -= 1; queued.delete(job.id); pump(); });
  }
  while (heavyRunning < 1 && heavyLane.length > 0) {
    const job = heavyLane.shift();
    heavyRunning += 1;
    void processJob(job).finally(() => { heavyRunning -= 1; queued.delete(job.id); pump(); });
  }
}

async function queue(id) {
  if (queued.has(id)) return;
  queued.add(id);
  try {
    const info = await probe(partPath(id));
    const strategy = plan(info);
    (strategy === "transcode" ? heavyLane : lightLane).push({ id, info, strategy });
    pump();
  } catch (error) {
    queued.delete(id);
    await report(id, { status: "failed", error: String(error.message).slice(0, 300) });
  }
}

// -------------------------------------------------------------------- inbox

const seen = new Map(); // path -> size at the last scan

function titleFrom(file) {
  return path.basename(file, path.extname(file)).replace(/[._]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Untitled";
}

async function scanFolder(folder, sisOnly) {
  let entries = [];
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isFile() || !VIDEO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
    const file = path.join(folder, entry.name);
    let info;
    try {
      info = await stat(file);
    } catch {
      continue;
    }
    // Only take a file once its size has stopped changing (still copying otherwise).
    if (seen.get(file) !== info.size || info.size === 0) {
      seen.set(file, info.size);
      continue;
    }
    seen.delete(file);
    try {
      const { id } = await site("register", { title: titleFrom(entry.name), originalName: entry.name, size: info.size, sisOnly });
      await mkdir(INCOMING, { recursive: true });
      await rename(file, partPath(id)); // same drive: instant
      await writeFile(path.join(INCOMING, `${id}.json`), JSON.stringify({ originalName: entry.name, sisOnly }));
      await log(`added ${entry.name} as ${id}${sisOnly ? " (Sis Movies)" : ""}`);
      void queue(id);
    } catch (error) {
      await log(`couldn't add ${entry.name}: ${error.message} (trying again shortly)`);
    }
  }
}

let scanning = false;
async function scanInbox() {
  if (scanning) return;
  scanning = true;
  try {
    await scanFolder(INBOX, false);
    await scanFolder(SIS_INBOX, true);
  } finally {
    scanning = false;
  }
}

/** After a restart: carry on with anything the site still expects. */
async function resume() {
  let parts = [];
  try {
    parts = (await readdir(INCOMING)).filter((name) => name.endsWith(".part"));
  } catch {
    return;
  }
  if (parts.length === 0) return;
  let videos;
  try {
    videos = new Map((await site("list")).videos.map((video) => [video.id, video]));
  } catch (error) {
    await log(`couldn't reach the site to resume (${error.message}); trying again in a minute`);
    setTimeout(resume, 60_000);
    return;
  }
  for (const name of parts) {
    const id = name.slice(0, -5);
    const video = videos.get(id);
    if (!video) {
      await unlink(path.join(INCOMING, name)).catch(() => {});
      await unlink(path.join(INCOMING, `${id}.json`)).catch(() => {});
    } else if (video.status === "queued" || video.status === "processing") {
      void queue(id);
    }
  }
}

// ----------------------------------------------------------------- commands

async function command(input) {
  const id = typeof input.id === "string" && /^[\w-]{1,64}$/.test(input.id) ? input.id : null;
  switch (input.action) {
    case "delete": {
      if (id) {
        await cancel(id);
        await unlink(partPath(id)).catch(() => {});
        await unlink(path.join(INCOMING, `${id}.json`)).catch(() => {});
      }
      for (const name of Array.isArray(input.names) ? input.names : []) {
        if (typeof name === "string" && NAME_PATTERN.test(name)) await unlink(path.join(VIDEO_DIR, name)).catch(() => {});
      }
      await log(`deleted ${id ?? "files"}`);
      return { ok: true };
    }
    case "cancel":
      if (!id) return { ok: false, error: "Missing id" };
      return (await cancel(id)) ? { ok: true } : { ok: false, error: "Nothing is converting for that video." };
    case "retry": {
      if (!id) return { ok: false, error: "Missing id" };
      try {
        await stat(partPath(id));
      } catch {
        await report(id, { status: "failed", error: "The original file is gone; drop it into the inbox again." });
        return { ok: false, error: "The original file is gone." };
      }
      void queue(id);
      return { ok: true };
    }
    case "icon":
      return appIcon(input.path);
    case "ping":
      return { ok: true, converting: [...converting.keys()], waiting: [...lightLane, ...heavyLane].map((job) => job.id) };
    default:
      return { ok: false, error: "Unknown action" };
  }
}

async function cancel(id) {
  let found = false;
  for (const lane of [lightLane, heavyLane]) {
    const index = lane.findIndex((job) => job.id === id);
    if (index >= 0) {
      lane.splice(index, 1);
      queued.delete(id);
      found = true;
      await report(id, { status: "failed", error: "Cancelled." });
    }
  }
  const child = converting.get(id);
  if (child) {
    cancelled.add(id);
    child.kill();
    found = true;
  }
  return found;
}

// ------------------------------------------------------------- PC reporter
// The site runs on another PC, so this PC tells it what the hero shows:
// CPU/GPU/RAM, running programs (matched there against your game and app
// lists), idle time and what the Spotify desktop app plays. Same readings the
// site used to take itself.

/** Run a command with a time limit; resolves to stdout ("" on failure). */
function capture(command, args, timeoutMs, extraEnv) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, args, { windowsHide: true, env: extraEnv ? { ...process.env, ...extraEnv } : process.env });
    } catch {
      resolve("");
      return;
    }
    let stdout = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", (data) => {
      if (stdout.length < 4_000_000) stdout += data.toString();
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve("");
    });
    child.on("close", () => {
      clearTimeout(timer);
      resolve(stdout);
    });
  });
}

const powershell = (script, timeoutMs = 8000, extraEnv) =>
  capture("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], timeoutMs, extraEnv);

let previousTicks = null;
function cpuPercent() {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    const t = cpu.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  const previous = previousTicks;
  previousTicks = { idle, total, at: Date.now() };
  if (!previous || Date.now() - previous.at > 10_000) return null;
  const dt = total - previous.total;
  return dt > 0 ? Math.max(0, Math.min(100, Math.round(100 * (1 - (idle - previous.idle) / dt)))) : null;
}

let gpuCounterFailures = 0;
async function gpuUsage() {
  const empty = { gpu: null, gpuName: null, gpuMemoryUsedMb: null, gpuMemoryTotalMb: null, gpuTemperatureC: null };
  const smi = await capture("nvidia-smi", ["--query-gpu=name,memory.total,utilization.gpu,memory.used,temperature.gpu", "--format=csv,noheader,nounits"], 2500);
  const line = smi.split(/\r?\n/).map((v) => v.trim()).find(Boolean);
  if (line) {
    const parts = line.split(",").map((v) => v.trim());
    const values = parts.map((v) => Number(v));
    const num = (i) => (Number.isFinite(values[i]) ? values[i] : null);
    return {
      gpu: num(2) === null ? null : Math.max(0, Math.min(100, Math.round(num(2)))),
      gpuName: parts[0] ? parts[0].slice(0, 120) : null,
      gpuMemoryUsedMb: num(3),
      gpuMemoryTotalMb: num(1),
      gpuTemperatureC: num(4) === null ? null : Math.round(num(4)),
    };
  }
  if (gpuCounterFailures >= 2) return empty;
  const out = await powershell("$samples = (Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples; if ($samples) { [math]::Round((($samples | Measure-Object CookedValue -Sum).Sum), 0) }", 3000);
  const value = Number(out.trim());
  if (!out.trim() || !Number.isFinite(value)) {
    gpuCounterFailures += 1;
    return empty;
  }
  gpuCounterFailures = 0;
  return { ...empty, gpu: Math.max(0, Math.min(100, Math.round(value))) };
}

async function systemUsage() {
  const cpu = cpuPercent();
  const gpu = await gpuUsage();
  const total = os.totalmem();
  const used = Math.max(0, total - os.freemem());
  return {
    cpu,
    memory: total > 0 ? Math.max(0, Math.min(100, Math.round((used / total) * 100))) : null,
    memoryUsedBytes: used,
    memoryTotalBytes: total,
    ...gpu,
  };
}

const PC_SCRIPT = [
  "Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;" +
    "public static class PersonalIdle{[StructLayout(LayoutKind.Sequential)]struct L{public uint cbSize;public uint dwTime;}" +
    '[DllImport("user32.dll")]static extern bool GetLastInputInfo(ref L l);' +
    "public static long Ms(){L l=new L();l.cbSize=(uint)Marshal.SizeOf(typeof(L));" +
    "if(!GetLastInputInfo(ref l))return -1;return unchecked((uint)Environment.TickCount-l.dwTime);}}'",
  "'IDLE|' + [PersonalIdle]::Ms()",
  "$s = Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1 -ExpandProperty MainWindowTitle",
  "'TITLE|' + $s",
  "Get-Process | Where-Object { $_.Path } | ForEach-Object { $t = try { $_.StartTime.ToUniversalTime().ToString('o') } catch { '' }; $w = if ($_.MainWindowHandle -ne 0) { '1' } else { '0' }; \"P|$($_.Path)|$t|$w\" }",
].join("\n");

const MEDIA_SESSION_SCRIPT = [
  "$ErrorActionPreference='Stop'",
  "Add-Type -AssemblyName System.Runtime.WindowsRuntime",
  "$m=[System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'}|Select-Object -First 1",
  "function Await($o,[Type]$t){$k=$m.MakeGenericMethod($t).Invoke($null,@($o));$null=$k.Wait(4000);$k.Result}",
  "$T=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]",
  "$P=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]",
  "$g=Await ($T::RequestAsync()) $T",
  "$s=$g.GetSessions()|Where-Object{$_.SourceAppUserModelId -match 'spotify'}|Select-Object -First 1",
  "if(-not $s){'{}';exit}",
  "$p=Await ($s.TryGetMediaPropertiesAsync()) $P",
  "$l=$s.GetTimelineProperties()",
  "@{title=$p.Title;artist=$p.Artist;album=$p.AlbumTitle;status=[string]$s.GetPlaybackInfo().PlaybackStatus;position=[long]$l.Position.TotalMilliseconds;duration=[long]$l.EndTime.TotalMilliseconds;updated=$l.LastUpdatedTime.ToUnixTimeMilliseconds()}|ConvertTo-Json -Compress",
].join("\n");

const ICON_SCRIPT =
  "Add-Type -AssemblyName System.Drawing; " +
  "$i = [System.Drawing.Icon]::ExtractAssociatedIcon($env:PERSONAL_APP_PATH); " +
  "$m = New-Object System.IO.MemoryStream; " +
  "$i.ToBitmap().Save($m, [System.Drawing.Imaging.ImageFormat]::Png); " +
  "[Convert]::ToBase64String($m.ToArray())";

const pc = { system: null, processes: null, idleMs: null, media: null, spotifyWindowTitle: null };
let pcBusy = false;
let mediaBusy = false;
let reportFailedAt = 0;

async function readPrograms() {
  if (pcBusy) return;
  pcBusy = true;
  try {
    const out = await powershell(PC_SCRIPT, 10_000);
    if (!out.trim()) return;
    const processes = [];
    for (const raw of out.split(/\r?\n/)) {
      const line = raw.trim();
      if (line.startsWith("IDLE|")) {
        const value = Number(line.slice(5));
        pc.idleMs = Number.isFinite(value) && value >= 0 ? value : null;
      } else if (line.startsWith("TITLE|")) {
        pc.spotifyWindowTitle = line.slice(6).trim().slice(0, 400) || null;
      } else if (line.startsWith("P|")) {
        const parts = line.slice(2).split("|");
        if (parts.length < 3) continue;
        const hasWindow = parts.pop() === "1";
        const time = Date.parse(parts.pop() ?? "");
        const filePath = parts.join("|").trim();
        const name = filePath.split(/[\\/]/).pop()?.toLowerCase();
        if (!name) continue;
        processes.push({ name: name.slice(0, 260), path: filePath.slice(0, 1024), startedAt: Number.isFinite(time) ? time : null, hasWindow });
      }
    }
    pc.processes = processes.slice(0, 3000);
  } finally {
    pcBusy = false;
  }
}

async function readMedia() {
  if (mediaBusy) return;
  mediaBusy = true;
  try {
    const out = (await powershell(MEDIA_SESSION_SCRIPT, 8000)).trim();
    try {
      const value = out ? JSON.parse(out) : {};
      pc.media = value.title && value.artist
        ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 400) : v]))
        : null;
    } catch {
      pc.media = null;
    }
  } finally {
    mediaBusy = false;
  }
}

let tick = 0;
async function reportPc() {
  tick += 1;
  if (tick % 2 === 1) void readPrograms();
  if (tick % 3 === 1) void readMedia();
  try {
    pc.system = await systemUsage();
    await site("pc", { report: pc });
  } catch (error) {
    if (Date.now() - reportFailedAt > 5 * 60_000) {
      reportFailedAt = Date.now();
      await log(`couldn't send PC stats to the site: ${error.message}`);
    }
  }
}

async function appIcon(appPath) {
  // Only icons of programs that are running right now.
  if (typeof appPath !== "string" || !pc.processes?.some((proc) => proc.path === appPath)) {
    return { ok: false, error: "Not running" };
  }
  const png = (await powershell(ICON_SCRIPT, 8000, { PERSONAL_APP_PATH: appPath })).trim();
  return png ? { ok: true, png } : { ok: false, error: "No icon" };
}

// --------------------------------------------------------------------- http

async function serveFile(request, response, name, download) {
  const match = NAME_PATTERN.exec(name);
  const file = path.join(VIDEO_DIR, name);
  let size;
  try {
    size = (await stat(file)).size;
  } catch {
    response.writeHead(404).end("Not found");
    return;
  }
  const headers = {
    "Content-Type": CONTENT_TYPES[match[1]] ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  if (download) {
    headers["Content-Type"] = "video/mp4";
    headers["Content-Disposition"] = `attachment; filename="${download}.mp4"`;
  }
  const range = /^bytes=(\d*)-(\d*)$/.exec((request.headers.range ?? "").trim());
  let start = 0;
  let end = size - 1;
  let status = 200;
  if (range) {
    start = range[1] ? Number(range[1]) : NaN;
    end = range[2] ? Number(range[2]) : NaN;
    if (Number.isNaN(start)) {
      start = Math.max(0, size - (Number.isNaN(end) ? 0 : end));
      end = size - 1;
    } else if (Number.isNaN(end) || end >= size) {
      end = size - 1;
    }
    if (start > end || start >= size) {
      response.writeHead(416, { ...headers, "Content-Range": `bytes */${size}` }).end();
      return;
    }
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = String(end - start + 1);
  response.writeHead(status, headers);
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  const stream = createReadStream(file, { start, end });
  stream.on("error", () => response.destroy());
  response.on("close", () => stream.destroy());
  stream.pipe(response);
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", "http://localhost");

    if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/v/")) {
      const name = url.pathname.slice(3);
      const exp = Number(url.searchParams.get("exp"));
      const dl = (url.searchParams.get("dl") ?? "").replace(/[^a-zA-Z0-9 ._-]/g, "_").slice(0, 120);
      const sig = url.searchParams.get("sig") ?? "";
      if (!NAME_PATTERN.test(name) || !Number.isFinite(exp) || exp * 1000 < Date.now() || !safeEqual(sig, hmac(`${name}.${exp}.${dl}`))) {
        response.writeHead(404).end("Not found");
        return;
      }
      await serveFile(request, response, name, dl);
      return;
    }

    if (request.method === "POST" && url.pathname === "/control") {
      let body = "";
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 20_000) break;
      }
      const time = Number(request.headers["x-media-time"]);
      const signature = String(request.headers["x-media-signature"] ?? "");
      if (body.length > 20_000 || !Number.isFinite(time) || Math.abs(Date.now() - time) > 5 * 60_000 || !safeEqual(signature, hmac(`${time}.${body}`))) {
        response.writeHead(404).end("Not found");
        return;
      }
      let input = {};
      try {
        input = JSON.parse(body);
      } catch {}
      const result = await command(input);
      response.writeHead(result.ok ? 200 : 400, { "Content-Type": "application/json" }).end(JSON.stringify(result));
      return;
    }

    if (url.pathname === "/health") {
      response.writeHead(200, { "Content-Type": "text/plain" }).end("ok");
      return;
    }

    response.writeHead(404).end("Not found");
  } catch (error) {
    await log(`request error: ${error.message}`);
    if (!response.headersSent) response.writeHead(500).end("Error");
    else response.destroy();
  }
});

await mkdir(SIS_INBOX, { recursive: true });
await mkdir(INCOMING, { recursive: true });
server.listen(PORT, "127.0.0.1", () => {
  void log(`movie server on 127.0.0.1:${PORT}, files in ${VIDEO_DIR}, site ${SITE_URL}`);
});
void resume();
setInterval(() => void scanInbox(), 10_000);
if (env.REPORT_PC !== "0") {
  setInterval(() => void reportPc(), 3_000);
  void reportPc();
}
void scanInbox();
