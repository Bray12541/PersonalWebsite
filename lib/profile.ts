import "server-only";

import { cache } from "react";

import { db } from "@/lib/db";

export const getPublicProfile = cache(async () => {
  return db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    include: {
      links: {
        where: { visible: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
      galleryPhotos: {
        where: { visible: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
    },
  });
});

export async function getOwnerProfile(ownerId: string) {
  return db.profile.findUnique({
    where: { ownerId },
    include: {
      links: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
      galleryPhotos: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
      guestbookEntries: {
        orderBy: [{ approved: "asc" }, { createdAt: "desc" }],
      },
    },
  });
}

export type PublicProfile = NonNullable<
  Awaited<ReturnType<typeof getPublicProfile>>
>;
