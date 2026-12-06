import {
  NowPlayingView,
  safeHttpUrl,
  type ListeningTrack,
} from "@/components/public/NowPlayingView";
import { SpotifyNowPlaying } from "@/components/public/SpotifyNowPlaying";
import { getNowPlaying, spotifyConfig } from "@/lib/spotify";

type NowPlayingProps = {
  title: string | null;
  artist: string | null;
  artworkUrl: string | null;
  url: string | null;
  fallback: string | null;
  spotifyConnected: boolean;
};

function firstSavedTrack(value: string | null) {
  const line = value
    ?.split(/\r?\n/)
    .map((part) => part.trim())
    .find(Boolean);

  if (!line) return null;

  const [savedTitle = "", ...rest] = line.split(/\s+[—–-]\s+/);
  return {
    title: savedTitle.trim(),
    artist: rest.join(" — ").trim(),
  };
}

function savedTrack({
  title,
  artist,
  artworkUrl,
  url,
  fallback,
}: Omit<NowPlayingProps, "spotifyConnected">): ListeningTrack | null {
  const explicitTitle = title?.trim();

  if (explicitTitle) {
    return {
      title: explicitTitle,
      artist: artist?.trim() || null,
      artworkUrl: artworkUrl?.trim() || null,
      url: safeHttpUrl(url),
    };
  }

  const saved = firstSavedTrack(fallback);
  if (!saved?.title) return null;

  return {
    title: saved.title,
    artist: saved.artist || null,
    artworkUrl: artworkUrl?.trim() || null,
    url: null,
  };
}

export async function NowPlaying({ spotifyConnected, ...props }: NowPlayingProps) {
  if (spotifyConnected && spotifyConfig().configured) {
    // With Spotify connected the saved track is the last song Spotify
    // reported (lib/spotify.ts keeps it current); never the favourites list.
    const saved = savedTrack({ ...props, fallback: null });
    const initial = await getNowPlaying();
    return (
      <SpotifyNowPlaying
        initial={{ ...initial, serverNow: Date.now() }}
        saved={saved}
        favorite={savedTrack({ ...props, title: null })}
      />
    );
  }

  const saved = savedTrack(props);
  return <NowPlayingView track={saved} label="on_repeat" active={Boolean(saved)} />;
}
