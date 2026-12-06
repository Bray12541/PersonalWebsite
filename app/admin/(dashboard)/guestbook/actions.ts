"use server";

import { revalidatePath } from "next/cache";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";

function revalidateGuestbook() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/guestbook");
}

export async function approveGuestbookEntryAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const result = await db.guestbookEntry.updateMany({
    where: { id, profile: { ownerId: owner.id } },
    data: { approved: true, heldReason: null },
  });

  if (result.count > 0) revalidateGuestbook();
}

export async function hideGuestbookEntryAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const result = await db.guestbookEntry.updateMany({
    where: { id, profile: { ownerId: owner.id } },
    data: { approved: false },
  });

  if (result.count > 0) revalidateGuestbook();
}

export async function deleteGuestbookEntryAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const result = await db.guestbookEntry.deleteMany({
    where: { id, profile: { ownerId: owner.id } },
  });

  if (result.count > 0) revalidateGuestbook();
}
