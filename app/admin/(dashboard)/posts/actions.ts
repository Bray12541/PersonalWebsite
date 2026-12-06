"use server";

import { revalidatePath } from "next/cache";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fieldErrors, postSchema } from "@/lib/validation";

export type PostState = {
  ok?: boolean;
  savedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

function revalidatePosts() {
  revalidatePath("/");
  revalidatePath("/admin/posts");
  revalidatePath("/feed.xml");
}

export async function createPostAction(
  _previous: PostState,
  formData: FormData,
): Promise<PostState> {
  const { owner } = await requireOwner();

  const parsed = postSchema.safeParse({ body: formData.get("body") ?? "" });
  if (!parsed.success) {
    return { formError: "Check the post.", fieldErrors: fieldErrors(parsed.error) };
  }

  const profile = await db.profile.findUnique({
    where: { ownerId: owner.id },
    select: { id: true },
  });
  if (!profile) return { formError: "Create your profile first." };

  await db.post.create({ data: { profileId: profile.id, body: parsed.data.body } });
  revalidatePosts();
  return { ok: true, savedAt: Date.now() };
}

export async function deletePostAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const result = await db.post.deleteMany({
    where: { id, profile: { ownerId: owner.id } },
  });
  if (result.count > 0) revalidatePosts();
}
