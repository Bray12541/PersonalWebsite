import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Discord alerts for new guestbook messages. Each alert carries private
// hide/delete links for that one entry: the raw token only lives in the Discord
// message, the database keeps its SHA-256. Opening a link shows a confirm page,
// so Discord's own link previews can never change anything.

const WEBHOOK_PATTERN =
  /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

export function newModerationToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashModerationToken(token) };
}

export function hashModerationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Constant-time check of a link token against the stored hash. */
export function moderationTokenMatches(token: string, storedHash: string | null) {
  if (!storedHash || !token || token.length > 128) return false;
  const given = Buffer.from(hashModerationToken(token), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return given.length === stored.length && timingSafeEqual(given, stored);
}

function webhookUrl() {
  const value = process.env.GUESTBOOK_WEBHOOK_URL?.trim();
  return value && WEBHOOK_PATTERN.test(value) ? value : null;
}

export function guestbookWebhookConfigured() {
  return webhookUrl() !== null;
}

function appOrigin() {
  try {
    return new URL(process.env.APP_URL ?? "").origin;
  } catch {
    return null;
  }
}

export function moderationLink(id: string, token: string) {
  const origin = appOrigin();
  if (!origin) return null;
  const url = new URL(`/guestbook/moderate/${encodeURIComponent(id)}`, origin);
  url.searchParams.set("t", token);
  return url.toString();
}

/** Visitors' text is shown verbatim: no markdown, links or mentions. */
function plain(text: string, max: number) {
  const trimmed = text.length > max ? `${text.slice(0, max - 1)}…` : text;
  return trimmed.replace(/([\\`*_~|>#\[\]()-])/g, "\\$1").replace(/@/g, "@\u200b");
}

type Entry = { id: string; name: string; message: string; createdAt: Date };

/**
 * Post a new entry to the owner's Discord webhook. Never throws: a Discord
 * outage must not stop anyone signing the guestbook.
 */
export async function notifyGuestbookEntry(
  entry: Entry,
  token: string,
  heldReason: string | null = null,
) {
  const url = webhookUrl();
  if (!url) return;

  const link = moderationLink(entry.id, token);
  const origin = appOrigin();
  const actions = [
    link
      ? heldReason
        ? `[Approve or delete this message](${link})`
        : `[Hide or delete this message](${link})`
      : null,
    origin ? `[Open guestbook admin](${origin}/admin/guestbook)` : null,
  ]
    .filter(Boolean)
    .join("  ·  ");

  const body = {
    username: "Guestbook",
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: heldReason
          ? "Guestbook message held for review"
          : "New guestbook message",
        color: heldReason ? 0xf59e0b : 0x22c55e,
        fields: [
          { name: "From", value: plain(entry.name, 200) || "\u200b" },
          { name: "Message", value: plain(entry.message, 1000) || "\u200b" },
          ...(heldReason
            ? [{ name: "Why it was held", value: plain(heldReason, 200) || "\u200b" }]
            : []),
          ...(actions ? [{ name: "Moderate", value: actions }] : []),
        ],
        timestamp: entry.createdAt.toISOString(),
      },
    ],
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.warn(`Guestbook webhook returned ${response.status}`);
    }
  } catch {
    console.warn("Guestbook webhook could not be reached");
  }
}
