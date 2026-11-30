"use server";

import { revalidatePath } from "next/cache";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fieldErrors, galleryPhotoSchema } from "@/lib/validation";

export type GalleryActionState = {
  ok?: boolean;
  addedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

function readGalleryPhoto(formData: FormData) {
  return galleryPhotoSchema.safeParse({
    imageUrl: formData.get("imageUrl") ?? "",
    caption: formData.get("caption") ?? "",
    alt: formData.get("alt") ?? "",
    visible: formData.get("visible") === "on",
  });
}

function revalidateGallery() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/gallery");
}

async function profileFor(ownerId: string) {
  return db.profile.findUnique({
    where: { ownerId },
    select: { id: true },
  });
}

export async function addGalleryPhotoAction(
  _previous: GalleryActionState,
  formData: FormData,
): Promise<GalleryActionState> {
  const { owner } = await requireOwner();
  const parsed = readGalleryPhoto(formData);

  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const profile = await profileFor(owner.id);
  if (!profile) return { formError: "This account has no profile yet." };

  const last = await db.galleryPhoto.findFirst({
    where: { profileId: profile.id },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  await db.galleryPhoto.create({
    data: {
      profileId: profile.id,
      imageUrl: parsed.data.imageUrl,
      caption: parsed.data.caption.trim() || null,
      alt: parsed.data.alt.trim() || null,
      visible: parsed.data.visible,
      position: (last?.position ?? -1) + 1,
    },
  });

  revalidateGallery();
  return { ok: true, addedAt: Date.now() };
}

export async function updateGalleryPhotoAction(
  _previous: GalleryActionState,
  formData: FormData,
): Promise<GalleryActionState> {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (!id) return { formError: "That photo could not be found." };

  const parsed = readGalleryPhoto(formData);
  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const result = await db.galleryPhoto.updateMany({
    where: { id, profile: { ownerId: owner.id } },
    data: {
      imageUrl: parsed.data.imageUrl,
      caption: parsed.data.caption.trim() || null,
      alt: parsed.data.alt.trim() || null,
    },
  });

  if (result.count === 0) {
    return { formError: "That photo could not be found." };
  }

  revalidateGallery();
  return { ok: true };
}

export async function toggleGalleryPhotoAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const photo = await db.galleryPhoto.findFirst({
    where: { id, profile: { ownerId: owner.id } },
    select: { id: true, visible: true },
  });

  if (!photo) return;

  await db.galleryPhoto.update({
    where: { id: photo.id },
    data: { visible: !photo.visible },
  });

  revalidateGallery();
}

export async function moveGalleryPhotoAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  const direction = String(formData.get("direction") ?? "");

  if (direction !== "up" && direction !== "down") return;

  const photos = await db.galleryPhoto.findMany({
    where: { profile: { ownerId: owner.id } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, position: true },
  });

  const index = photos.findIndex((photo) => photo.id === id);
  const neighborIndex = direction === "up" ? index - 1 : index + 1;
  const current = photos[index];
  const neighbor = photos[neighborIndex];

  if (!current || !neighbor) return;

  await db.$transaction([
    db.galleryPhoto.update({
      where: { id: current.id },
      data: { position: neighbor.position },
    }),
    db.galleryPhoto.update({
      where: { id: neighbor.id },
      data: { position: current.position },
    }),
  ]);

  revalidateGallery();
}

export async function deleteGalleryPhotoAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const result = await db.galleryPhoto.deleteMany({
    where: { id, profile: { ownerId: owner.id } },
  });

  if (result.count > 0) {
    const remaining = await db.galleryPhoto.findMany({
      where: { profile: { ownerId: owner.id } },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });

    if (remaining.length > 0) {
      await db.$transaction(
        remaining.map((photo, index) =>
          db.galleryPhoto.update({
            where: { id: photo.id },
            data: { position: index },
          }),
        ),
      );
    }
  }

  revalidateGallery();
}
