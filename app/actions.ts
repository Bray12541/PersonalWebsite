"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";

import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db";
import { sisUnlocked } from "@/lib/sis-movies";
import { aiModerateGuestbook, aiModerationConfigured } from "@/lib/guestbook-ai";
import { filterGuestbookMessage } from "@/lib/guestbook-filter";
import {
  guestbookWebhookConfigured,
  newModerationToken,
  notifyGuestbookEntry,
} from "@/lib/guestbook-moderation";
import { fieldErrors, guestbookSchema, movieSuggestionSchema } from "@/lib/validation";
import { visitorId } from "@/lib/visitor";

// Public action: anyone can sign the guestbook, so there is no requireOwner().
// Spam is held back by a honeypot field, per-visitor and site-wide rate
// limits, a no-links rule, the built-in content filter (lib/guestbook-filter)
// and, when ANTHROPIC_API_KEY is set, an AI check (lib/guestbook-ai). Clean
// messages are published immediately; doubtful ones wait for the owner's
// approval in /admin/guestbook or from the Discord alert.

export type GuestbookState = {
  ok?: boolean;
  /** Saved, but waiting for the owner's review before it is shown. */
  held?: boolean;
  signedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

async function visitorKey() {
  const headerList = await headers();
  const ip =
    headerList.get("cf-connecting-ip") ??
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerList.get("x-real-ip") ??
    "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

export async function signGuestbookAction(
  _previous: GuestbookState,
  formData: FormData,
): Promise<GuestbookState> {
  // Bots fill every field; people never see this one.
  if (String(formData.get("website") ?? "").trim() !== "") {
    return { ok: true, signedAt: Date.now() };
  }

  const parsed = guestbookSchema.safeParse({
    name: formData.get("name") ?? "",
    message: formData.get("message") ?? "",
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrors(parsed.error) };
  }

  const visitor = consumeRateLimit(
    `guestbook:${await visitorKey()}`,
    3,
    10 * 60 * 1000,
  );
  const site = consumeRateLimit("guestbook:global", 40, 60 * 60 * 1000);
  if (!visitor.allowed || !site.allowed) {
    return {
      formError: "Too many messages right now. Try again in a few minutes.",
    };
  }

  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!profile) return { formError: "The guestbook isn't set up yet." };

  // 1. Built-in filter: instant and free. Clear junk is sent back to fix.
  const filtered = filterGuestbookMessage(parsed.data.name, parsed.data.message);
  if (filtered.action === "reject") {
    return { formError: filtered.message };
  }

  const duplicate = await db.guestbookEntry.findFirst({
    where: {
      profileId: profile.id,
      message: { equals: parsed.data.message, mode: "insensitive" },
      createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
    select: { id: true },
  });
  if (duplicate) {
    return { formError: "That message was already posted." };
  }

  // 2. AI check, when configured: it has the final say, including on
  //    messages the filter flagged (so "cocktail" or a friendly "hell yeah"
  //    can still go through). Without it, flagged messages are held.
  let heldReason: string | null =
    filtered.action === "hold" ? filtered.reason : null;
  if (aiModerationConfigured()) {
    const verdict = await aiModerateGuestbook(
      parsed.data.name,
      parsed.data.message,
    );
    if (verdict.decision === "block") {
      return { formError: "That message can't be posted here." };
    }
    heldReason = verdict.decision === "hold" ? verdict.reason : null;
  }

  const moderation = guestbookWebhookConfigured() ? newModerationToken() : null;

  const entry = await db.guestbookEntry.create({
    data: {
      profileId: profile.id,
      name: parsed.data.name,
      message: parsed.data.message,
      approved: heldReason === null,
      heldReason,
      moderationTokenHash: moderation?.hash ?? null,
    },
    select: { id: true, name: true, message: true, createdAt: true },
  });

  if (moderation) {
    // Sent after the response so a slow Discord never delays the visitor.
    after(() => notifyGuestbookEntry(entry, moderation.token, heldReason));
  }

  revalidatePath("/");
  revalidatePath("/admin/guestbook");
  return { ok: true, held: heldReason !== null, signedAt: Date.now() };
}

export type LikeResult = { ok: boolean; count?: number };

const LIKE_TARGETS = ["video", "guestbook", "suggestion"] as const;
type LikeTarget = (typeof LIKE_TARGETS)[number];

/**
 * Public action: one like per visitor per video or guestbook entry. Only
 * published items can be liked, repeats are ignored, and visitors are rate
 * limited. The visitor is a salted hash (lib/visitor.ts), never the IP.
 */
export async function likeAction(
  targetType: string,
  targetId: string,
): Promise<LikeResult> {
  if (
    !LIKE_TARGETS.includes(targetType as LikeTarget) ||
    typeof targetId !== "string" ||
    !/^[a-z0-9]{10,40}$/i.test(targetId)
  ) {
    return { ok: false };
  }

  const visitor = await visitorId("like");
  const limit = consumeRateLimit(`like:${visitor}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) return { ok: false };

  const target = targetType as LikeTarget;
  const exists =
    target === "video"
      ? await db.video.findFirst({
          where: {
            id: targetId,
            visible: true,
            status: "ready",
            ...((await sisUnlocked()) ? {} : { sisOnly: false }),
          },
          select: { likes: true },
        })
      : target === "suggestion"
        ? await db.movieSuggestion.findFirst({
            where: { id: targetId, status: { not: "declined" } },
            select: { likes: true },
          })
        : await db.guestbookEntry.findFirst({
            where: { id: targetId, approved: true },
            select: { likes: true },
          });
  if (!exists) return { ok: false };

  const inserted = await db.like.createMany({
    data: [{ targetType: target, targetId, visitor }],
    skipDuplicates: true,
  });
  if (inserted.count === 0) return { ok: true, count: exists.likes };

  const updated =
    target === "video"
      ? await db.video.update({
          where: { id: targetId },
          data: { likes: { increment: 1 } },
          select: { likes: true },
        })
      : target === "suggestion"
        ? await db.movieSuggestion.update({
            where: { id: targetId },
            data: { likes: { increment: 1 } },
            select: { likes: true },
          })
        : await db.guestbookEntry.update({
          where: { id: targetId },
          data: { likes: { increment: 1 } },
          select: { likes: true },
        });

  return { ok: true, count: updated.likes };
}

export type SuggestionState = {
  ok?: boolean;
  sentAt?: number;
  /** Set when the title had already been suggested and got a +1 instead. */
  merged?: boolean;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

function normalizedTitle(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Public action: suggest something for Movies & more. Same protection as the
 * guestbook (honeypot, rate limits, no links). Suggesting an open title again
 * counts as a +1 for it instead of a duplicate.
 */
export async function suggestMovieAction(
  _previous: SuggestionState,
  formData: FormData,
): Promise<SuggestionState> {
  if (String(formData.get("website") ?? "").trim() !== "") {
    return { ok: true, sentAt: Date.now() };
  }

  const parsed = movieSuggestionSchema.safeParse({
    title: formData.get("title") ?? "",
    note: formData.get("note") ?? "",
    name: formData.get("name") ?? "",
  });
  if (!parsed.success) {
    return { fieldErrors: fieldErrors(parsed.error) };
  }

  const visitor = consumeRateLimit(
    `suggest:${await visitorKey()}`,
    5,
    10 * 60 * 1000,
  );
  const site = consumeRateLimit("suggest:global", 60, 60 * 60 * 1000);
  if (!visitor.allowed || !site.allowed) {
    return { formError: "Too many suggestions right now. Try again in a few minutes." };
  }

  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!profile) return { formError: "Suggestions aren't set up yet." };

  const wanted = normalizedTitle(parsed.data.title);
  const open = await db.movieSuggestion.findMany({
    where: { profileId: profile.id, status: { not: "declined" } },
    select: { id: true, title: true },
    take: 500,
    orderBy: { createdAt: "desc" },
  });
  const existing = open.find((item) => normalizedTitle(item.title) === wanted);

  if (existing) {
    const inserted = await db.like.createMany({
      data: [{ targetType: "suggestion", targetId: existing.id, visitor: await visitorId("like") }],
      skipDuplicates: true,
    });
    if (inserted.count > 0) {
      await db.movieSuggestion.update({
        where: { id: existing.id },
        data: { likes: { increment: 1 } },
      });
    }
  } else {
    await db.movieSuggestion.create({
      data: {
        profileId: profile.id,
        title: parsed.data.title,
        note: parsed.data.note || null,
        name: parsed.data.name || null,
      },
    });
  }

  revalidatePath("/movies");
  revalidatePath("/admin/movies");
  return { ok: true, sentAt: Date.now(), merged: Boolean(existing) };
}
