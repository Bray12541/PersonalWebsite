import "server-only";

import { cache } from "react";

import { db } from "@/lib/db";

export const getPublicProfile = cache(async () => {
  return db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: {
      displayName: true,
      headline: true,
      bio: true,
      avatarUrl: true,
      bannerUrl: true,
      interests: true,
      setupDetails: true,
      setupImageUrl: true,
      setupLoads: true,
      currentGameImageUrl: true,
      nowPlayingTitle: true,
      nowPlayingArtist: true,
      nowPlayingArtworkUrl: true,
      nowPlayingUrl: true,
      musicFavorites: true,
      // Only the timestamp: the refresh token must never reach public code.
      spotifyConnectedAt: true,
      gamingFavorites: true,
      accentColor: true,
      backgroundStyle: true,
      glow: true,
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
