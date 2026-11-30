"use server";

import { revalidatePath } from "next/cache";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { defaultLinkLabel } from "@/lib/platforms";
import { fieldErrors, linkSchema } from "@/lib/validation";

export type LinkActionState = {
  ok?: boolean;
  addedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

function readLink(formData: FormData) {
  return linkSchema.safeParse({
    platform: formData.get("platform") ?? "",
    url: formData.get("url") ?? "",
    label: formData.get("label") ?? "",
    visible: formData.get("visible") === "on",
  });
}

function revalidateLinks() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/links");
}

async function profileFor(ownerId: string) {
  return db.profile.findUnique({
    where: { ownerId },
    select: { id: true },
  });
}

export async function addLinkAction(
  _previous: LinkActionState,
  formData: FormData,
): Promise<LinkActionState> {
  const { owner } = await requireOwner();
  const parsed = readLink(formData);

  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const profile = await profileFor(owner.id);
  if (!profile) return { formError: "This account has no profile yet." };

  const last = await db.socialLink.findFirst({
    where: { profileId: profile.id },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  await db.socialLink.create({
    data: {
      profileId: profile.id,
      platform: parsed.data.platform,
      url: parsed.data.url,
      label:
        parsed.data.label.trim() || defaultLinkLabel(parsed.data.platform),
      visible: parsed.data.visible,
      position: (last?.position ?? -1) + 1,
    },
  });

  revalidateLinks();
  return { ok: true, addedAt: Date.now() };
}

export async function updateLinkAction(
  _previous: LinkActionState,
  formData: FormData,
): Promise<LinkActionState> {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  if (!id) return { formError: "That link could not be found." };

  const parsed = readLink(formData);
  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const result = await db.socialLink.updateMany({
    where: { id, profile: { ownerId: owner.id } },
    data: {
      platform: parsed.data.platform,
      url: parsed.data.url,
      label:
        parsed.data.label.trim() || defaultLinkLabel(parsed.data.platform),
      visible: parsed.data.visible,
    },
  });

  if (result.count === 0) {
    return { formError: "That link could not be found." };
  }

  revalidateLinks();
  return { ok: true };
}

export async function toggleLinkAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const link = await db.socialLink.findFirst({
    where: { id, profile: { ownerId: owner.id } },
    select: { id: true, visible: true },
  });

  if (!link) return;

  await db.socialLink.update({
    where: { id: link.id },
    data: { visible: !link.visible },
  });

  revalidateLinks();
}

export async function moveLinkAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");
  const direction = String(formData.get("direction") ?? "");

  if (direction !== "up" && direction !== "down") return;

  const links = await db.socialLink.findMany({
    where: { profile: { ownerId: owner.id } },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, position: true },
  });

  const index = links.findIndex((link) => link.id === id);
  const neighborIndex = direction === "up" ? index - 1 : index + 1;
  const current = links[index];
  const neighbor = links[neighborIndex];

  if (!current || !neighbor) return;

  await db.$transaction([
    db.socialLink.update({
      where: { id: current.id },
      data: { position: neighbor.position },
    }),
    db.socialLink.update({
      where: { id: neighbor.id },
      data: { position: current.position },
    }),
  ]);

  revalidateLinks();
}

export async function deleteLinkAction(formData: FormData) {
  const { owner } = await requireOwner();
  const id = String(formData.get("id") ?? "");

  const result = await db.socialLink.deleteMany({
    where: { id, profile: { ownerId: owner.id } },
  });

  if (result.count > 0) {
    // Close the gap left behind so positions stay 0..n-1.
    const remaining = await db.socialLink.findMany({
      where: { profile: { ownerId: owner.id } },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });

    await db.$transaction(
      remaining.map((link, index) =>
        db.socialLink.update({
          where: { id: link.id },
          data: { position: index },
        }),
      ),
    );
  }

  revalidateLinks();
}
