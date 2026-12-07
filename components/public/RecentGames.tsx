/* eslint-disable @next/next/no-img-element */

import { History } from "lucide-react";

import { getRecentGames } from "@/lib/profile";
import { SoftText, ThemeText } from "@/components/public/ThemeText";

function timeAgo(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 2) return "just_now";
  if (minutes < 60) return `${minutes}m_ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h_ago`;
  return `${Math.floor(hours / 24)}d_ago`;
}

function playTime(ms: number) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = minutes / 60;
  return hours < 10 ? `${hours.toFixed(1)}h` : `${Math.round(hours)}h`;
}

function safeCover(url: string | null) {
  const value = url?.trim();
  return value && (value.startsWith("/") || /^https?:\/\//i.test(value))
    ? value
    : null;
}

export async function RecentGames() {
  const games = await getRecentGames(6);
  const now = Date.now();
  const weekMs = games.reduce((total, game) => total + game.weekPlayMs, 0);

  return (
    <section
      id="recent-games"
      className="dashboard-card motion-lift flex min-h-[180px] flex-col overflow-hidden p-5"
    >
      <div className="flex items-center gap-3">
        <span className="term-card-icon">
          <History className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <div>
          <h2 className="term-heading">
            <span aria-hidden="true" className="term-accent">
              $
            </span>
            <ThemeText hacker="recently_played" bunny="🕹️ Recently played" />
          </h2>
          <p className="term-label mt-1">
            <SoftText
              text={weekMs >= 60_000 ? `// ${playTime(weekMs)}_this_week` : "// last_30_days"}
            />
          </p>
        </div>
      </div>

      {games.length > 0 ? (
        <ul className="recent-games-list mt-4 grid gap-x-6 gap-y-2.5">
          {games.map((game) => {
            const cover = safeCover(game.coverUrl);
            return (
              <li key={game.key} className="flex min-w-0 items-center gap-3">
                <span className="term-media flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden bg-[#010402] p-1">
                  {cover ? (
                    <img
                      src={cover}
                      alt=""
                      loading="lazy"
                      className="h-full w-full rounded-sm object-contain"
                    />
                  ) : (
                    <span className="font-mono text-[12px] font-semibold text-[color:var(--term-bright)]/70">
                      {game.title.charAt(0).toUpperCase()}
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-semibold text-[color:var(--term-bright)]">
                    {game.title}
                  </span>
                  <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
                    <SoftText text={timeAgo(now - game.lastPlayedAt.getTime())} />
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[color:var(--term-body)]">
                  {playTime(game.recentPlayMs)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center py-4 text-center">
          <History
            className="h-5 w-5 text-[var(--accent)]/25"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="mt-2 font-mono text-[10px] text-[color:var(--term-muted)]">
            no_sessions_logged_yet
          </p>
        </div>
      )}
    </section>
  );
}
