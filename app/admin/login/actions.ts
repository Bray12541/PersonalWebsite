"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  clearRateLimit,
  consumeRateLimit,
} from "@/lib/auth/rate-limit";
import { createSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loginSchema } from "@/lib/validation";

export type LoginState = { error?: string };

const GENERIC_ERROR = "That email and password do not match an owner account.";
const WINDOW_MS = 10 * 60 * 1_000;

let dummyHash: Promise<string> | null = null;

function getDummyHash() {
  dummyHash ??= hashPassword(randomBytes(24).toString("base64url"));
  return dummyHash;
}

async function requestIp() {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return requestHeaders.get("x-real-ip")?.trim() || "local";
}

export async function signInAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  }

  const ip = await requestIp();
  const emailKey = parsed.data.email.toLowerCase();

  const ipLimit = consumeRateLimit(`login:ip:${ip}`, 12, WINDOW_MS);
  const pairLimit = consumeRateLimit(
    `login:pair:${ip}:${emailKey}`,
    6,
    WINDOW_MS,
  );
  // The address headers can be spoofed when the app is reached directly, so
  // keep an email-only bucket that rotating them cannot bypass.
  const emailLimit = consumeRateLimit(`login:email:${emailKey}`, 6, WINDOW_MS);

  if (!ipLimit.allowed || !pairLimit.allowed || !emailLimit.allowed) {
    return { error: "Too many attempts. Wait a few minutes and try again." };
  }

  const owner = await db.owner.findUnique({
    where: { email: parsed.data.email },
  });

  // Always pay the scrypt cost so a missing account cannot be detected by
  // response time alone.
  const storedHash = owner?.passwordHash ?? (await getDummyHash());
  const passwordMatches = await verifyPassword(
    parsed.data.password,
    storedHash,
  );

  if (!owner || !passwordMatches) {
    return { error: GENERIC_ERROR };
  }

  clearRateLimit(`login:ip:${ip}`);
  clearRateLimit(`login:pair:${ip}:${emailKey}`);
  clearRateLimit(`login:email:${emailKey}`);
  await createSession(owner.id);
  redirect("/admin");
}
