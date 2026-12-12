import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

// The private link between the site and the Personal Control app on the host
// PC. The app reads the same files from the site folder:
// - .data/control-token: a random key created on first use. /api/control only
//   answers requests that carry it AND come straight to 127.0.0.1, never
//   through the Cloudflare tunnel.
// - .data/control-settings.json: switches the app flips (maintenance mode,
//   pause game detection, pause live Spotify, a custom status, pause the video
//   queue, watch parties off) and the weather card's town. The site re-reads it every couple of seconds, so no restart.

const DATA_DIR = path.join(process.cwd(), ".data");
const TOKEN_FILE = path.join(DATA_DIR, "control-token");
const SETTINGS_FILE = path.join(DATA_DIR, "control-settings.json");
const SETTINGS_TTL_MS = 2_000;

export type ControlSettings = {
  maintenance: boolean;
  maintenanceMessage: string;
  pauseGames: boolean;
  hideSpotify: boolean;
  customStatus: string | null;
  /** Epoch ms when the custom status ends; null keeps it until cleared. */
  customStatusUntil: number | null;
  videoQueuePaused: boolean;
  /** Town the weather card uses. Private: never sent to visitors. */
  weatherPlace: string | null;
  /** Turns watch parties off (and ends running ones). */
  partiesOff: boolean;
};

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  maintenance: false,
  maintenanceMessage: "",
  pauseGames: false,
  hideSpotify: false,
  customStatus: null,
  customStatusUntil: null,
  videoQueuePaused: false,
  weatherPlace: null,
  partiesOff: false,
};

let cached: { value: ControlSettings; at: number } | null = null;

function clean(raw: unknown): ControlSettings {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<ControlSettings>;
  const status =
    typeof value.customStatus === "string" ? value.customStatus.trim().slice(0, 48) : "";
  return {
    maintenance: value.maintenance === true,
    maintenanceMessage:
      typeof value.maintenanceMessage === "string"
        ? value.maintenanceMessage.slice(0, 200)
        : "",
    pauseGames: value.pauseGames === true,
    hideSpotify: value.hideSpotify === true,
    customStatus: status || null,
    customStatusUntil:
      typeof value.customStatusUntil === "number" && Number.isFinite(value.customStatusUntil)
        ? value.customStatusUntil
        : null,
    videoQueuePaused: value.videoQueuePaused === true,
    weatherPlace:
      typeof value.weatherPlace === "string" && value.weatherPlace.trim()
        ? value.weatherPlace.trim().slice(0, 80)
        : null,
    partiesOff: value.partiesOff === true,
  };
}

/** Current switches. Cheap enough to call on every request (cached briefly). */
export function readControlSettings(): ControlSettings {
  if (cached && Date.now() - cached.at < SETTINGS_TTL_MS) return cached.value;
  let value = DEFAULT_CONTROL_SETTINGS;
  try {
    value = clean(JSON.parse(readFileSync(SETTINGS_FILE, "utf8")));
  } catch {
    // Missing or unreadable file: everything off.
  }
  cached = { value, at: Date.now() };
  return value;
}

export function writeControlSettings(patch: Partial<ControlSettings>) {
  const next = clean({ ...readControlSettings(), ...patch });
  mkdirSync(DATA_DIR, { recursive: true });
  const temp = `${SETTINGS_FILE}.tmp`;
  writeFileSync(temp, JSON.stringify(next, null, 2));
  renameSync(temp, SETTINGS_FILE);
  cached = { value: next, at: Date.now() };
  return next;
}

/** The custom status text, if one is set and has not run out. */
export function activeCustomStatus(now = Date.now()) {
  const settings = readControlSettings();
  if (!settings.customStatus) return null;
  if (settings.customStatusUntil !== null && settings.customStatusUntil <= now) return null;
  return settings.customStatus;
}

let tokenHash: Buffer | null = null;

function controlTokenHash() {
  if (tokenHash) return tokenHash;
  let token = "";
  try {
    token = readFileSync(TOKEN_FILE, "utf8").trim();
  } catch {
    // Created below.
  }
  if (token.length < 32) {
    token = randomBytes(32).toString("hex");
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
  }
  tokenHash = createHash("sha256").update(token).digest();
  return tokenHash;
}

/**
 * True only for a request made on this PC straight to the Next.js port (no
 * Cloudflare or proxy headers, a loopback Host) that carries the control key.
 */
export function controlAuthorized(request: Request) {
  const headers = request.headers;
  // Cloudflare always adds these to tunnel traffic.
  if (headers.has("cf-ray") || headers.has("cf-connecting-ip") || headers.has("x-real-ip")) {
    return false;
  }
  // Next.js fills x-forwarded-for with the socket address itself, so it is
  // present on direct requests too: every hop in it must be this machine.
  const forwarded = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!forwarded.every((ip) => /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip))) {
    return false;
  }

  const host = (headers.get("host") ?? "").toLowerCase();
  if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) return false;

  const supplied = /^Bearer\s+(\S+)$/i.exec(headers.get("authorization") ?? "")?.[1];
  if (!supplied) return false;

  const suppliedHash = createHash("sha256").update(supplied).digest();
  return timingSafeEqual(suppliedHash, controlTokenHash());
}
