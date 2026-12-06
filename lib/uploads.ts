import "server-only";

import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/** Public URL prefix for uploaded files, served by app/uploads/[name]/route.ts. */
export const UPLOAD_URL_PREFIX = "/uploads/";

/** Largest single upload accepted after the browser has resized it. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Largest background track; stays under the Server Action body limit. */
export const MAX_AUDIO_BYTES = 9 * 1024 * 1024;

const TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp3: "audio/mpeg",
} as const;

type Extension = keyof typeof TYPES;

/** Random hex name plus a known extension; nothing else is ever served. */
const NAME_PATTERN = /^[a-f0-9]{32}\.(jpg|png|webp|gif|mp3)$/;

export function uploadDir() {
  const configured = process.env.UPLOAD_DIR?.trim();
  return path.resolve(configured || path.join(process.cwd(), "uploads"));
}

/** Identify the image from its first bytes; the browser's MIME type is not trusted. */
function sniffExtension(bytes: Uint8Array): Extension | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "png";
  }
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return "gif";
  }
  const riff = String.fromCharCode(...bytes.subarray(0, 4));
  const webp = String.fromCharCode(...bytes.subarray(8, 12));
  if (riff === "RIFF" && webp === "WEBP") return "webp";
  return null;
}

/** MP3 with an ID3 tag, or a bare MPEG audio frame header. */
function isMp3(bytes: Uint8Array) {
  if (bytes.length < 4) return false;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  return bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0;
}

export type SaveUploadResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

async function store(bytes: Uint8Array, extension: Extension) {
  const name = `${randomBytes(16).toString("hex")}.${extension}`;
  const directory = uploadDir();
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), bytes, { flag: "wx" });
  return `${UPLOAD_URL_PREFIX}${name}`;
}

export async function saveImageUpload(file: File): Promise<SaveUploadResult> {
  if (file.size === 0) return { ok: false, error: "That file is empty." };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "That photo is larger than 8 MB." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = sniffExtension(bytes);
  if (!extension) {
    return {
      ok: false,
      error: "Only JPEG, PNG, WebP and GIF images can be uploaded.",
    };
  }

  return { ok: true, url: await store(bytes, extension) };
}

export async function saveAudioUpload(file: File): Promise<SaveUploadResult> {
  if (file.size === 0) return { ok: false, error: "That file is empty." };
  if (file.size > MAX_AUDIO_BYTES) {
    return { ok: false, error: "That track is larger than 9 MB." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isMp3(bytes)) {
    return { ok: false, error: "Only MP3 files can be used as background music." };
  }

  return { ok: true, url: await store(bytes, "mp3") };
}

function nameFromUrl(url: string) {
  if (!url.startsWith(UPLOAD_URL_PREFIX)) return null;
  const name = url.slice(UPLOAD_URL_PREFIX.length);
  return NAME_PATTERN.test(name) ? name : null;
}

/** Remove the stored file behind an /uploads/ URL. Other URLs are ignored. */
export async function deleteUpload(url: string) {
  const name = nameFromUrl(url);
  if (!name) return;
  await unlink(path.join(uploadDir(), name)).catch(() => {});
}

export async function readUpload(name: string) {
  const match = NAME_PATTERN.exec(name);
  if (!match) return null;

  try {
    const body = await readFile(path.join(uploadDir(), name));
    return { body, contentType: TYPES[match[1] as Extension] };
  } catch {
    return null;
  }
}

/** Discord attachment links expire after about a day ("ex=" in the URL). */
const EXPIRING_HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net"]);

export function isExpiringImageUrl(value: string | null | undefined) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      EXPIRING_HOSTS.has(url.hostname) &&
      /^\/(ephemeral-)?attachments\//.test(url.pathname)
    );
  } catch {
    return false;
  }
}

/**
 * Copy an expiring Discord attachment image into UPLOAD_DIR and return its
 * /uploads/ URL. Any other URL comes back unchanged; so does this one if the
 * copy fails, so saving the profile never breaks over it.
 */
export async function keepExpiringImage<T extends string | null>(value: T): Promise<T> {
  if (!value || !isExpiringImageUrl(value)) return value;

  try {
    const response = await fetch(value, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return value;
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > MAX_UPLOAD_BYTES) return value;

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) return value;
    const extension = sniffExtension(bytes);
    if (!extension || extension === "mp3") return value;
    return (await store(bytes, extension)) as T;
  } catch {
    return value;
  }
}
