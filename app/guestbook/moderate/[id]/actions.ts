"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { db } from "@/lib/db";
import { moderationTokenMatches } from "@/lib/guestbook-moderation";

// Authorised by the private token from the owner's Discord alert instead of a
// session: only someone holding that one entry's link can hide or delete it.

const ACTIONS = ["hide", "show", "delete"] as const;
type ModerationAction = (typeof ACTIONS)[number];

function isAction(value: string): value is ModerationAction {
  return (ACTIONS as readonly string[]).includes(value);
}

export async function moderateGuestbookEntryAction(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const token = String(formData.get("token") ?? "");
  const action = String(formData.get("action") ?? "");
  if (!id || !isAction(action)) return;

  const entry = await db.guestbookEntry.findUnique({
    where: { id },
    select: { moderationTokenHash: true },
  });
  if (!entry || !moderationTokenMatches(token, entry.moderationTokenHash)) {
    redirect(`/guestbook/moderate/${encodeURIComponent(id)}?invalid=1`);
  }

  if (action === "delete") {
    await db.guestbookEntry.delete({ where: { id } });
  } else {
    await db.guestbookEntry.update({
      where: { id },
      data:
        action === "show"
          ? { approved: true, heldReason: null }
          : { approved: false },
    });
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/guestbook");

  const params = new URLSearchParams({ done: action });
  if (action !== "delete") params.set("t", token);
  redirect(`/guestbook/moderate/${encodeURIComponent(id)}?${params}`);
}
