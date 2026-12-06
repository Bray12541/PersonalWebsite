import os from "node:os";

import {
  getGuestbookEntries,
  getRecentGames,
  getWeeklyVisitors,
  type PublicProfile,
} from "@/lib/profile";
import { getPresence, lastSeenText } from "@/lib/presence";
import { getNowPlaying } from "@/lib/spotify";

type LiveTickerProps = {
  profile: PublicProfile;
};

function formatUptime(seconds: number) {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

async function nowPlayingText(profile: PublicProfile) {
  if (profile.spotifyConnectedAt) {
    const state = await getNowPlaying();
    if (state.status === "playing" || state.status === "desktop") return `${state.track.title} — ${state.track.artist}`;
    if (state.status === "paused" || state.status === "recent") {
      return `${state.track.title} — ${state.track.artist} (last played)`;
    }
  }
  const title = profile.nowPlayingTitle?.trim();
  if (!title) return null;
  const artist = profile.nowPlayingArtist?.trim();
  return artist ? `${title} — ${artist}` : title;
}

/** Scrolling status line under the hero. Server-rendered on each visit. */
export async function LiveTicker({ profile }: LiveTickerProps) {
  const [entries, games, playing, visitors, presence] = await Promise.all([
    getGuestbookEntries(30),
    getRecentGames(6),
    nowPlayingText(profile),
    getWeeklyVisitors(),
    getPresence(),
  ]);

  const latest = entries[0];
  const items = [
    `status: ${lastSeenText(presence) ?? "online"}`,
    visitors > 0
      ? `visitors_this_week: ${visitors}`
      : null,
    playing ? `now_playing: ${playing}` : null,
    games[0] ? `last_played: ${games[0].title}` : null,
    `guestbook: ${entries.length} ${entries.length === 1 ? "msg" : "msgs"}${
      latest ? ` // latest from ${latest.name}` : ""
    }`,
    `sys_uptime: ${formatUptime(os.uptime())}`,
  ].filter((item): item is string => Boolean(item));

  const row = (hidden: boolean) => (
    <div className="ticker-row" aria-hidden={hidden || undefined}>
      {items.map((item, index) => (
        <span key={index} className="ticker-item">
          <span className="term-accent" aria-hidden="true">
            &gt;
          </span>{" "}
          {item}
        </span>
      ))}
      <span className="ticker-item">
        <span className="term-accent" aria-hidden="true">
          &gt;
        </span>{" "}
        hint: type &apos;help&apos; anywhere, or{" "}
        {/* TerminalFx opens the hidden terminal for any [data-open-terminal]. */}
        <button
          type="button"
          data-open-terminal
          tabIndex={hidden ? -1 : undefined}
          className="ticker-link"
        >
          open_terminal
        </button>
      </span>
    </div>
  );

  return (
    <div className="live-ticker" role="marquee" aria-label="Live status">
      <div className="ticker-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
