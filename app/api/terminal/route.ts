import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { getGameActivity } from "@/lib/game-activity";
import { platformMeta, displayHost } from "@/lib/platforms";
import { parseInterests } from "@/lib/profile-format";
import {
  getGuestbookEntries,
  getPublicProfile,
  getPublicVideos,
  getRecentGames,
  getRecentPosts,
  getWeeklyVisitors,
} from "@/lib/profile";
import { getNowPlaying } from "@/lib/spotify";
import { DISCORD_HANDLE } from "@/lib/validation";

// Data for the hidden terminal's commands (ls, cat, np, games, log…). Only
// what the public page already shows: no Sis Movies, nothing held or hidden.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const limit = consumeRateLimit("terminal:global", 20_000, 10 * 60 * 1_000);
  if (!limit.allowed) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  const [profile, games, guestbook, posts, videos, visitors, nowPlaying, game] =
    await Promise.all([
      getPublicProfile(),
      getRecentGames(5),
      getGuestbookEntries(3),
      getRecentPosts(5),
      getPublicVideos(),
      getWeeklyVisitors(),
      getNowPlaying().catch(() => null),
      getGameActivity().catch(() => null),
    ]);

  if (!profile) return Response.json({ error: "No profile" }, { status: 404 });

  return Response.json(
    {
      name: profile.displayName,
      bio: profile.bio ?? "",
      interests: parseInterests(profile.interests),
      links: profile.links.map((link) => {
        const handle = link.platform === "discord" && DISCORD_HANDLE.test(link.url.trim());
        return {
          label: link.label?.trim() || platformMeta(link.platform).label,
          // A Discord username has no profile URL: show it instead of a link.
          target: handle ? link.url.trim() : displayHost(link.url),
          href: handle ? null : `/go/${link.id}`,
        };
      }),
      nowPlaying:
        nowPlaying && "track" in nowPlaying
          ? {
              status: nowPlaying.status,
              title: nowPlaying.track.title,
              artist: nowPlaying.track.artist,
            }
          : profile.nowPlayingTitle
            ? {
                status: "last",
                title: profile.nowPlayingTitle,
                artist: profile.nowPlayingArtist ?? "",
              }
            : null,
      playing: game && game.status === "playing" ? game.title : null,
      games: games.map((item) => ({
        title: item.title,
        lastPlayedAt: item.lastPlayedAt.getTime(),
        weekMinutes: Math.round(item.weekPlayMs / 60_000),
      })),
      log: posts.map((post) => ({ body: post.body, at: post.createdAt.getTime() })),
      guestbook: guestbook.map((entry) => ({
        name: entry.name,
        message: entry.message,
        at: entry.createdAt.getTime(),
      })),
      movies: { count: videos.length, latest: videos.slice(0, 3).map((video) => video.title) },
      photos: profile.galleryPhotos.length,
      visitorsThisWeek: visitors,
      serverNow: Date.now(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
