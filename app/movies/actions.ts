"use server";

import { redirect } from "next/navigation";

import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { verifyPassword } from "@/lib/auth/password";
import { getSisPasswordHash } from "@/lib/profile";
import { clearSisUnlockCookie, setSisUnlockCookie } from "@/lib/sis-movies";
import { visitorId } from "@/lib/visitor";

// Public by design: the password itself is the guard. Attempts are rate
// limited per visitor, and the password is never logged.

export type SisUnlockState = { error?: string; attemptedAt?: number };

export async function unlockSisMoviesAction(
  _previous: SisUnlockState,
  formData: FormData,
): Promise<SisUnlockState> {
  const password = String(formData.get("password") ?? "");
  if (!password || password.length > 128) {
    return { error: "enter_the_password", attemptedAt: Date.now() };
  }

  const visitor = await visitorId("sis");
  const limit = consumeRateLimit(`sis:${visitor}`, 8, 15 * 60 * 1000);
  if (!limit.allowed) {
    return {
      error: `too_many_tries — wait ${Math.ceil(limit.retryAfterSeconds / 60)} min`,
      attemptedAt: Date.now(),
    };
  }

  const passwordHash = await getSisPasswordHash();
  if (!passwordHash || !(await verifyPassword(password, passwordHash))) {
    return { error: "access_denied — wrong password", attemptedAt: Date.now() };
  }

  await setSisUnlockCookie(passwordHash);
  redirect("/movies?tab=sis");
}

export async function lockSisMoviesAction() {
  await clearSisUnlockCookie();
  redirect("/movies?tab=sis");
}
