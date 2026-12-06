import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";

import { getSisPasswordHash } from "@/lib/profile";

// The password-locked "Sis Movies" tab. The password is set in Admin → Movies
// and stored as an scrypt hash. Unlocking sets a cookie holding an HMAC of that
// hash, so changing or clearing the password locks everyone out again.

export const SIS_COOKIE = "personal_sis";
const UNLOCK_DAYS = 30;

const SECRET =
  process.env.VISITOR_SALT?.trim() ||
  createHash("sha256")
    .update(
      `sis|${process.env.DATABASE_URL ?? ""}|${process.env.DISCORD_CLIENT_SECRET ?? ""}|${
        process.env.SPOTIFY_CLIENT_SECRET ?? ""
      }`,
    )
    .digest("hex");

function unlockToken(passwordHash: string) {
  return createHmac("sha256", SECRET).update(`sis-unlock|${passwordHash}`).digest("base64url");
}

/** True when a password has been set (otherwise the tab can't be opened). */
export async function sisMoviesConfigured() {
  return Boolean(await getSisPasswordHash());
}

/** True when this visitor has entered the current password. */
export const sisUnlocked = cache(async () => {
  const passwordHash = await getSisPasswordHash();
  if (!passwordHash) return false;
  const value = (await cookies()).get(SIS_COOKIE)?.value;
  if (!value) return false;
  const expected = Buffer.from(unlockToken(passwordHash));
  const supplied = Buffer.from(value);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
});

export async function setSisUnlockCookie(passwordHash: string) {
  (await cookies()).set(SIS_COOKIE, unlockToken(passwordHash), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: UNLOCK_DAYS * 24 * 60 * 60,
  });
}

export async function clearSisUnlockCookie() {
  (await cookies()).delete(SIS_COOKIE);
}
