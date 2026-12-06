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
      // Approved open-apps list; only used to decide whether the panel shows.
      trackedApps: true,
      backgroundTrackUrl: true,
      backgroundTrackTitle: true,
      accentColor: true,
      backgroundStyle: true,
      glow: true,
      design: true,
      galleryPhotos: {
        where: { visible: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      },
      links: {
        where: { visible: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, platform: true, label: true, url: true },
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
  /** Play time over the last 7 days, in milliseconds. */
  weekPlayMs: number;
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

  const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const games = new Map<string, RecentGame>();
  const intervals = new Map<string, [number, number][]>();
  for (const session of sessions) {
    if (!games.has(session.gameKey)) {
      games.set(session.gameKey, {
        key: session.gameKey,
        title: session.title,
        coverUrl: session.coverUrl,
        lastPlayedAt: session.endedAt,
        recentPlayMs: 0,
        weekPlayMs: 0,
      });
      intervals.set(session.gameKey, []);
    }
    intervals
      .get(session.gameKey)!
      .push([session.startedAt.getTime(), session.endedAt.getTime()]);
  }

  // Sessions of one game can overlap (two game processes, or a restart that
  // picked up a different process), so merge them before adding up the time.
  for (const [key, list] of intervals) {
    const game = games.get(key)!;
    list.sort((a, b) => a[0] - b[0]);
    let merged: [number, number] | null = null;
    const add = ([start, end]: [number, number]) => {
      game.recentPlayMs += Math.max(0, end - Math.max(start, since.getTime()));
      game.weekPlayMs += Math.max(0, end - Math.max(start, weekStart));
    };
    for (const [start, end] of list) {
      if (merged && start <= merged[1]) {
        merged[1] = Math.max(merged[1], end);
      } else {
        if (merged) add(merged);
        merged = [start, end];
      }
    }
    if (merged) add(merged);
  }

  return [...games.values()].slice(0, limit);
});

/** Published guestbook messages, newest first. */
export const getGuestbookEntries = cache(async (limit = 30) => {
  return db.guestbookEntry.findMany({
    where: { approved: true },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, name: true, message: true, likes: true, createdAt: true },
  });
});

/** Distinct visitors over the last 7 days (see app/api/views). */
export const getWeeklyVisitors = cache(async () => {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const rows = await db.visit.groupBy({
    by: ["visitor"],
    where: { day: { gte: since } },
  });
  return rows.length;
});

/** One guestbook entry for the Discord hide/delete link page. */
export async function getGuestbookEntryForModeration(id: string) {
  if (!id || id.length > 64) return null;
  return db.guestbookEntry.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      message: true,
      approved: true,
      createdAt: true,
      moderationTokenHash: true,
    },
  });
}

export async function getOwnerVideos(ownerId: string) {
  return db.video.findMany({
    where: { profile: { ownerId } },
    orderBy: { createdAt: "desc" },
  });
}

const listedVideoSelect = {
  id: true,
  title: true,
  description: true,
  durationSec: true,
  posterName: true,
  views: true,
  likes: true,
  createdAt: true,
} as const;

/** Videos in the password-locked Sis Movies tab. Check sisUnlocked() first. */
export const getSisVideos = cache(async () => {
  return db.video.findMany({
    where: { visible: true, status: "ready", sisOnly: true },
    orderBy: { createdAt: "desc" },
    select: listedVideoSelect,
  });
});

/** The Sis Movies password hash, for lib/sis-movies.ts only. */
export const getSisPasswordHash = cache(async () => {
  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { sisPasswordHash: true },
  });
  return profile?.sisPasswordHash ?? null;
});

/** Videos on the public Movies & more tab, newest first. */
export const getPublicVideos = cache(async () => {
  return db.video.findMany({
    where: { visible: true, status: "ready", sisOnly: false },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      description: true,
      durationSec: true,
      posterName: true,
      views: true,
      likes: true,
      createdAt: true,
    },
  });
});

export const getPublicVideo = cache(async (id: string) => {
  return db.video.findFirst({
    where: { id, visible: true, status: "ready" },
    select: {
      id: true,
      title: true,
      description: true,
      durationSec: true,
      posterName: true,
      fileName: true,
      sisOnly: true,
      views: true,
      likes: true,
      createdAt: true,
    },
  });
});

/** Newest status posts, for the log panel, the terminal and /feed.xml. */
export const getRecentPosts = cache(async (limit = 5) => {
  return db.post.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, body: true, createdAt: true },
  });
});

export async function getOwnerPosts(ownerId: string) {
  return db.post.findMany({
    where: { profile: { ownerId } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, body: true, createdAt: true },
  });
}

/** Suggestions shown on the public tab: open by votes, then added ones. */
export const getMovieSuggestions = cache(async () => {
  return db.movieSuggestion.findMany({
    where: { status: { in: ["open", "added"] } },
    orderBy: [{ likes: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      title: true,
      note: true,
      name: true,
      status: true,
      likes: true,
      createdAt: true,
    },
  });
});

export async function getOwnerSuggestions(ownerId: string) {
  return db.movieSuggestion.findMany({
    where: { profile: { ownerId } },
    orderBy: [{ status: "desc" }, { likes: "desc" }, { createdAt: "desc" }],
    take: 300,
  });
}
