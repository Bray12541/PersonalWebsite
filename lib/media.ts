import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

// Split hosting for Movies & more: the site (and its database) can run on one
// PC while the movie files stay on another, which runs deploy/media/
// media-server.mjs behind its own tunnel hostname. With MEDIA_URL and
// MEDIA_SECRET set, this site:
// - never stores, converts or streams video files itself,
// - sends players to short-lived signed links on the movie server, after the
//   usual checks (visible, ready, Sis Movies cookie),
// - accepts reports from the movie server at /api/media, signed with the
//   same secret.

const SIGNED_LINK_SECONDS = 12 * 60 * 60;
const REQUEST_WINDOW_MS = 5 * 60_000;
const NAME_PATTERN = /^[a-f0-9]{32}\.(mp4|webm|jpg)$/;

function config() {
  const url = (process.env.MEDIA_URL ?? "").trim().replace(/\/+$/, "");
  const secret = (process.env.MEDIA_SECRET ?? "").trim();
  return { url, secret, on: /^https?:\/\//.test(url) && secret.length >= 32 };
}

/** True when the movie files live on a separate movie server. */
export function mediaRemote() {
  return config().on;
}

function hmac(secret: string, text: string) {
  return createHmac("sha256", secret).update(text).digest("base64url");
}

/**
 * A link to a file on the movie server that works for 12 hours. With a
 * download name, the server sends it as an attachment.
 */
export function signedMediaUrl(name: string, download?: string) {
  const { url, secret } = config();
  if (!NAME_PATTERN.test(name)) return null;
  const exp = Math.floor(Date.now() / 1000) + SIGNED_LINK_SECONDS;
  const dl = download ? download.replace(/[^a-zA-Z0-9 ._-]/g, "_").slice(0, 120) || "video" : "";
  const sig = hmac(secret, `${name}.${exp}.${dl}`);
  const query = new URLSearchParams({ exp: String(exp), sig });
  if (dl) query.set("dl", dl);
  return `${url}/v/${name}?${query}`;
}

/** Checks a request the movie server signed (headers x-media-time / x-media-signature). */
export function verifyMediaRequest(request: Request, body: string) {
  const { secret, on } = config();
  if (!on) return false;
  const time = Number(request.headers.get("x-media-time"));
  const supplied = request.headers.get("x-media-signature") ?? "";
  if (!Number.isFinite(time) || Math.abs(Date.now() - time) > REQUEST_WINDOW_MS) return false;
  const expected = Buffer.from(hmac(secret, `${time}.${body}`));
  const given = Buffer.from(supplied);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Tell the movie server to do something (delete files, cancel, retry). Best effort. */
export async function mediaCommand(action: string, data: Record<string, unknown>) {
  const { url, secret, on } = config();
  if (!on) return { ok: false as const, error: "No movie server is set up." };
  const body = JSON.stringify({ action, ...data });
  const time = Date.now();
  try {
    const response = await fetch(`${url}/control`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-media-time": String(time),
        "x-media-signature": hmac(secret, `${time}.${body}`),
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const result = (await response.json().catch(() => null)) as ({ ok?: boolean; error?: string } & Record<string, unknown>) | null;
    return result?.ok
      ? { ok: true as const, data: result }
      : { ok: false as const, error: result?.error ?? `Movie server answered ${response.status}` };
  } catch {
    return { ok: false as const, error: "The movie PC isn't reachable right now." };
  }
}

export const MEDIA_UPLOAD_MESSAGE =
  "Movies are stored on the movie PC: drop the file into its inbox folder (inbox\\sis for Sis Movies) and it shows up here once converted.";
