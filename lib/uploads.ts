import "server-only";

import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/** Public URL prefix for uploaded files, served by app/uploads/[name]/route.ts. */
export const UPLOAD_URL_PREFIX = "/uploads/";

/** Largest single upload accepted after the browser has resized it. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
} as const;

type Extension = keyof typeof TYPES;

/** Random hex name plus a known extension; nothing else is ever served. */
const NAME_PATTERN = /^[a-f0-9]{32}\.(jpg|png|webp|gif)$/;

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

export type SaveUploadResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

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

  const name = `${randomBytes(16).toString("hex")}.${extension}`;
  const directory = uploadDir();
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), bytes, { flag: "wx" });

  return { ok: true, url: `${UPLOAD_URL_PREFIX}${name}` };
}

function nameFromUrl(url: string) {
  if (!url.startsWith(UPLOAD_URL_PREFIX)) return null;
  const name = url.slice(UPLOAD_URL_PREFIX.length);
  return NAME_PATTERN.test(name) ? name : null;
}

/** Remove the stored file behind an /uploads/ URL. Other URLs are ignored. */
export async function deleteImageUpload(url: string) {
  const name = nameFromUrl(url);
  if (!name) return;
  await unlink(path.join(uploadDir(), name)).catch(() => {});
}

export async function readImageUpload(name: string) {
  const match = NAME_PATTERN.exec(name);
  if (!match) return null;

  try {
    const body = await readFile(path.join(uploadDir(), name));
    return { body, contentType: TYPES[match[1] as Extension] };
  } catch {
    return null;
  }
}
