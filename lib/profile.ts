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

export type RecentGame = {
  key: string;
  title: string;
  coverUrl: string | null;
  lastPlayedAt: Date;
  /** Total play time over the last 30 days, in milliseconds. */
  recentPlayMs: number;
};

/** Distinct games from recorded play sessions, most recently played first. */
export const getRecentGames = cache(async (limit = 6): Promise<RecentGame[]> => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const sessions = await db.gameSession.findMany({
    where: { endedAt: { gte: since } },
    orderBy: { endedAt: "desc" },
    take: 400,
    select: {
      gameKey: true,
      title: true,
      coverUrl: true,
      startedAt: true,
      endedAt: true,
    },
  });

  const games = new Map<string, RecentGame>();
  for (const session of sessions) {
    const played = Math.max(
      0,
      session.endedAt.getTime() -
        Math.max(session.startedAt.getTime(), since.getTime()),
    );
    const existing = games.get(session.gameKey);
    if (existing) {
      existing.recentPlayMs += played;
    } else {
      games.set(session.gameKey, {
        key: session.gameKey,
        title: session.title,
        coverUrl: session.coverUrl,
        lastPlayedAt: session.endedAt,
        recentPlayMs: played,
      });
    }
  }

  return [...games.values()].slice(0, limit);
});

/** Published guestbook messages, newest first. */
export const getGuestbookEntries = cache(async (limit = 30) => {
  return db.guestbookEntry.findMany({
    where: { approved: true },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, name: true, message: true, createdAt: true },
  });
});
