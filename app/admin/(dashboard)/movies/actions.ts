"use server";

import { revalidatePath } from "next/cache";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { fieldErrors, sisPasswordSchema, videoDetailsSchema } from "@/lib/validation";
import { deleteVideoFiles, queueVideo } from "@/lib/videos";

export type VideoActionState = {
  ok?: boolean;
  savedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

function revalidateMovies() {
  revalidatePath("/movies");
  revalidatePath("/admin/movies");
}

export async function updateVideoAction(
  _previous: VideoActionState,
  formData: FormData,
): Promise<VideoActionState> {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const parsed = videoDetailsSchema.safeParse({
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    visible: formData.get("visible") === "on",
    sisOnly: formData.get("sisOnly") === "on",
  });
  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const result = await db.video.updateMany({
    where: { id, profile: { ownerId: owner.id } },
    data: {
      title: parsed.data.title,
      description: parsed.data.description.trim() || null,
      visible: parsed.data.visible,
      sisOnly: parsed.data.sisOnly,
    },
  });
  if (result.count === 0) return { formError: "That video could not be found." };

  revalidateMovies();
  revalidatePath(`/movies/${id}`);
  return { ok: true, savedAt: Date.now() };
}

export async function deleteVideoAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const video = await db.video.findFirst({
    where: { id, profile: { ownerId: owner.id } },
    select: { id: true, fileName: true, posterName: true },
  });
  if (!video) return;

  await db.video.delete({ where: { id: video.id } });
  await deleteVideoFiles(video);
  revalidateMovies();
}

export async function retryVideoAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const result = await db.video.updateMany({
    where: { id, status: "failed", profile: { ownerId: owner.id } },
    data: { status: "queued", progress: 0, error: null },
  });
  if (result.count > 0) {
    queueVideo(id);
    revalidateMovies();
  }
}

const SUGGESTION_STATUSES = ["open", "added", "declined"] as const;

export async function setSuggestionStatusAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!SUGGESTION_STATUSES.includes(status as (typeof SUGGESTION_STATUSES)[number])) return;

  await db.movieSuggestion.updateMany({
    where: { id, profile: { ownerId: owner.id } },
    data: { status },
  });
  revalidateMovies();
}

export async function deleteSuggestionAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const result = await db.movieSuggestion.deleteMany({
    where: { id, profile: { ownerId: owner.id } },
  });
  if (result.count > 0) {
    await db.like.deleteMany({ where: { targetType: "suggestion", targetId: id } });
  }
  revalidateMovies();
}

export type SisPasswordState = {
  ok?: boolean;
  cleared?: boolean;
  savedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

/** Set, change or clear the Sis Movies password. Changing it locks everyone out. */
export async function setSisPasswordAction(
  _previous: SisPasswordState,
  formData: FormData,
): Promise<SisPasswordState> {
  const { owner } = await requireOwner();

  if (formData.get("intent") === "clear") {
    await db.profile.updateMany({
      where: { ownerId: owner.id },
      data: { sisPasswordHash: null },
    });
    revalidateMovies();
    return { ok: true, cleared: true, savedAt: Date.now() };
  }

  const parsed = sisPasswordSchema.safeParse({ password: formData.get("password") ?? "" });
  if (!parsed.success) {
    return { formError: "Check the password.", fieldErrors: fieldErrors(parsed.error) };
  }

  const result = await db.profile.updateMany({
    where: { ownerId: owner.id },
    data: { sisPasswordHash: await hashPassword(parsed.data.password) },
  });
  if (result.count === 0) return { formError: "Create your profile first." };

  revalidateMovies();
  return { ok: true, savedAt: Date.now() };
}
