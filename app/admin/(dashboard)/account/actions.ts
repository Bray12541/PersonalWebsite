"use server";

import { revalidatePath } from "next/cache";

import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fieldErrors, passwordSchema } from "@/lib/validation";

export type PasswordActionState = {
  ok?: boolean;
  changedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

export async function changePasswordAction(
  _previous: PasswordActionState,
  formData: FormData,
): Promise<PasswordActionState> {
  const { owner, session } = await requireOwner();

  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get("currentPassword") ?? "",
    newPassword: formData.get("newPassword") ?? "",
    confirmPassword: formData.get("confirmPassword") ?? "",
  });

  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const valid = await verifyPassword(
    parsed.data.currentPassword,
    owner.passwordHash,
  );

  if (!valid) {
    return {
      formError: "Your current password is not correct.",
      fieldErrors: { currentPassword: "That password is not correct." },
    };
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);

  await db.$transaction([
    db.owner.update({ where: { id: owner.id }, data: { passwordHash } }),
    db.session.deleteMany({
      where: { ownerId: owner.id, id: { not: session.id } },
    }),
  ]);

  revalidatePath("/admin/account");

  return { ok: true, changedAt: Date.now() };
}

export async function signOutOtherSessionsAction() {
  const { owner, session } = await requireOwner();

  await db.session.deleteMany({
    where: { ownerId: owner.id, id: { not: session.id } },
  });

  revalidatePath("/admin/account");
}
