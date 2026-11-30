"use server";

import { revalidatePath } from "next/cache";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fieldErrors, profileSchema } from "@/lib/validation";

export type ProfileActionState = {
  ok?: boolean;
  savedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

export async function updateProfileAction(
  _previous: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const { owner } = await requireOwner();

  const profile = await db.profile.findUnique({
    where: { ownerId: owner.id },
    select: { id: true },
  });

  if (!profile) {
    return { formError: "This account has no profile yet." };
  }

  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName") ?? "",
    headline: formData.get("headline") ?? "",
    bio: formData.get("bio") ?? "",
    avatarUrl: formData.get("avatarUrl") ?? "",
    bannerUrl: formData.get("bannerUrl") ?? "",
    location: formData.get("location") ?? "",
    status: formData.get("status") ?? "",
    accentColor: formData.get("accentColor") ?? "",
    backgroundStyle: formData.get("backgroundStyle") ?? "",
    glow: formData.get("glow") === "on",
    showViews: formData.get("showViews") === "on",
  });

  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  await db.profile.update({
    where: { id: profile.id },
    data: parsed.data,
  });

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/profile");

  return { ok: true, savedAt: Date.now() };
}
