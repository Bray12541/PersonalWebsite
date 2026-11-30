import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/lib/db";

export const SESSION_COOKIE = "personal_session";
const SESSION_DAYS = 7;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

function clientIp(requestHeaders: Headers) {
  const forwarded = requestHeaders.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return requestHeaders.get("x-real-ip")?.trim() || null;
}

export async function createSession(ownerId: string) {
  const requestHeaders = await headers();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MS);
  const ip = clientIp(requestHeaders);
  const userAgent = requestHeaders.get("user-agent")?.slice(0, 300) ?? null;

  await db.session.create({
    data: {
      tokenHash: hashToken(token),
      ownerId,
      userAgent,
      ipHash: ip
        ? createHash("sha256").update(ip).digest("base64url")
        : null,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return { token, expiresAt };
}

export const getSession = cache(async () => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { owner: true },
  });

  if (!session || session.expiresAt.getTime() <= Date.now()) {
    if (session) {
      await db.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return null;
  }

  return session;
});

export async function requireOwner() {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  return { owner: session.owner, session };
}

export async function destroyCurrentSession() {
  const session = await getSession();
  const cookieStore = await cookies();

  if (session) {
    await db.session
      .delete({ where: { id: session.id } })
      .catch(() => {});
  }

  cookieStore.delete(SESSION_COOKIE);
}
