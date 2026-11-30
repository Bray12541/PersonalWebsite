import "server-only";

import { db } from "@/lib/db";

export async function getOwnerSessions(ownerId: string) {
  return db.session.findMany({
    where: { ownerId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userAgent: true,
      createdAt: true,
      expiresAt: true,
    },
  });
}
