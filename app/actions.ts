"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db";
import { fieldErrors, guestbookSchema } from "@/lib/validation";

// Public action: anyone can sign the guestbook, so there is no requireOwner().
// Entries are published immediately; spam is held back by a honeypot field,
// per-visitor and site-wide rate limits, and a no-links rule. The owner can
// hide or delete entries in /admin/guestbook.

export type GuestbookState = {
  ok?: boolean;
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

  await db.guestbookEntry.create({
    data: {
      profileId: profile.id,
      name: parsed.data.name,
      message: parsed.data.message,
      approved: true,
    },
  });

  revalidatePath("/");
  revalidatePath("/admin/guestbook");
  return { ok: true, signedAt: Date.now() };
}
