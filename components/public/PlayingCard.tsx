import { LiveGameCard } from "@/components/public/LiveGameCard";
import { getGameActivity } from "@/lib/game-activity";
import { safeImage } from "@/lib/image-source";
import { getRecentGames } from "@/lib/profile";
import { parseGame } from "@/lib/profile-format";
import type { PublicProfile } from "@/lib/profile";

export async function PlayingCard({ profile }: { profile: PublicProfile }) {
  const game = parseGame(profile.gamingFavorites);
  const saved = game
    ? {
        title: game.title,
        detail: game.detail,
        coverUrl: safeImage(profile.currentGameImageUrl, "/gaming-cover.jpg"),
      }
    : null;
  const [initial, [last]] = await Promise.all([getGameActivity(), getRecentGames(1)]);

  return (
    <LiveGameCard
      initial={{ ...initial, serverNow: Date.now() }}
      saved={saved}
      last={
        last
          ? { title: last.title, coverUrl: last.coverUrl, endedAt: last.lastPlayedAt.getTime() }
          : null
      }
    />
  );
}
