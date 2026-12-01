import "server-only";

import { db } from "@/lib/db";
import { appOrigin, requestOrigin } from "@/lib/discord";

export const SPOTIFY_AUTHORIZE_URL = "https://accounts.spotify.com/authorize";
export const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
export const SPOTIFY_STATE_COOKIE = "personal_spotify_state";
export const SPOTIFY_SCOPES = [
  "user-read-currently-playing",
  "user-read-recently-played",
].join(" ");

const SPOTIFY_API = "https://api.spotify.com/v1";
const CALLBACK_PATH = "/admin/spotify/callback";
/** How long a now-playing answer is shared between visitors. */
const NOW_PLAYING_TTL_MS = 5_000;

function readEnv(value: string | undefined) {
  return value?.trim() ?? "";
}

export function spotifyConfig() {
  const clientId = readEnv(process.env.SPOTIFY_CLIENT_ID);
  const clientSecret = readEnv(process.env.SPOTIFY_CLIENT_SECRET);
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

/** The redirect URL shown in the admin setup card, derived from APP_URL only. */
export function spotifyConfiguredRedirectUri() {
  const origin = appOrigin();
  return origin ? `${origin}${CALLBACK_PATH}` : null;
}

export function spotifyRedirectUriFor(request: Request) {
  return `${requestOrigin(request)}${CALLBACK_PATH}`;
}

function basicAuth(clientId: string, clientSecret: string) {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

export type SpotifyTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
};

export async function requestSpotifyToken(
  params: Record<string, string>,
): Promise<{ ok: boolean; status: number; body: SpotifyTokenResponse }> {
  const { clientId, clientSecret } = spotifyConfig();
  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: basicAuth(clientId, clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams(params).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });

  const body = (await response
    .json()
    .catch(() => ({}))) as SpotifyTokenResponse;

  if (!response.ok) {
    // Never log the body of a successful response: it carries tokens.
    console.error(
      `Spotify token request failed with ${response.status} ${body.error ?? ""}`,
    );
  }

  return { ok: response.ok, status: response.status, body };
}

// ---------------------------------------------------------------------------
// Now playing
// ---------------------------------------------------------------------------

export type NowPlayingTrack = {
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  url: string | null;
  durationMs: number;
};

export type NowPlayingState =
  | { status: "playing" | "paused"; track: NowPlayingTrack; progressMs: number; sampledAt: number }
  | { status: "recent"; track: NowPlayingTrack; playedAt: string; sampledAt: number }
  | { status: "idle"; sampledAt: number }
  | { status: "unavailable"; sampledAt: number };

type SpotifyImage = { url: string; width?: number | null };

type SpotifyItem = {
  type?: "track" | "episode";
  name?: string;
  duration_ms?: number;
  external_urls?: { spotify?: string };
  artists?: { name?: string }[];
  album?: { name?: string; images?: SpotifyImage[] };
  show?: { name?: string; publisher?: string; images?: SpotifyImage[] };
  images?: SpotifyImage[];
};

type AccessToken = { value: string; expiresAt: number; refreshToken: string };

let accessToken: AccessToken | null = null;
let cached: NowPlayingState | null = null;
let inFlight: Promise<NowPlayingState> | null = null;

function pickArtwork(images: SpotifyImage[] | undefined) {
  if (!images?.length) return null;
  // Spotify lists the largest first; 300px is plenty for the card.
  const medium = images.find((image) => (image.width ?? 0) <= 320);
  return (medium ?? images[0])?.url ?? null;
}

function toTrack(item: SpotifyItem | null | undefined): NowPlayingTrack | null {
  if (!item?.name) return null;

  const isEpisode = item.type === "episode";
  const artist = isEpisode
    ? item.show?.name ?? item.show?.publisher ?? ""
    : (item.artists ?? [])
        .map((entry) => entry.name)
        .filter(Boolean)
        .join(", ");

  return {
    title: item.name,
    artist,
    album: isEpisode ? null : item.album?.name ?? null,
    artworkUrl: pickArtwork(
      isEpisode ? item.images ?? item.show?.images : item.album?.images,
    ),
    url: item.external_urls?.spotify ?? null,
    durationMs: Math.max(0, item.duration_ms ?? 0),
  };
}

async function storedRefreshToken() {
  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true, spotifyRefreshToken: true },
  });
  return profile?.spotifyRefreshToken
    ? { profileId: profile.id, refreshToken: profile.spotifyRefreshToken }
    : null;
}

async function getAccessToken(): Promise<string | null> {
  const stored = await storedRefreshToken();
  if (!stored) {
    accessToken = null;
    return null;
  }

  if (
    accessToken &&
    accessToken.refreshToken === stored.refreshToken &&
    accessToken.expiresAt - 30_000 > Date.now()
  ) {
    return accessToken.value;
  }

  const { ok, body } = await requestSpotifyToken({
    grant_type: "refresh_token",
    refresh_token: stored.refreshToken,
  });

  if (!ok || !body.access_token) {
    accessToken = null;
    return null;
  }

  // Spotify may rotate the refresh token; keep the newest one.
  const refreshToken = body.refresh_token ?? stored.refreshToken;
  if (body.refresh_token && body.refresh_token !== stored.refreshToken) {
    await db.profile.update({
      where: { id: stored.profileId },
      data: { spotifyRefreshToken: body.refresh_token },
    });
  }

  accessToken = {
    value: body.access_token,
    expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
    refreshToken,
  };
  return accessToken.value;
}

async function spotifyGet(path: string, token: string) {
  return fetch(`${SPOTIFY_API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  });
}

async function fetchNowPlaying(): Promise<NowPlayingState> {
  const sampledAt = Date.now();
  const token = await getAccessToken();
  if (!token) return { status: "unavailable", sampledAt };

  const current = await spotifyGet(
    "/me/player/currently-playing?additional_types=track,episode",
    token,
  );

  if (current.status === 401) {
    accessToken = null;
    return { status: "unavailable", sampledAt };
  }

  if (current.ok && current.status !== 204) {
    const body = (await current.json().catch(() => null)) as {
      is_playing?: boolean;
      progress_ms?: number | null;
      item?: SpotifyItem | null;
    } | null;
    const track = toTrack(body?.item);

    if (track) {
      return {
        status: body?.is_playing ? "playing" : "paused",
        track,
        progressMs: Math.min(track.durationMs, Math.max(0, body?.progress_ms ?? 0)),
        sampledAt,
      };
    }
  } else if (!current.ok) {
    console.error(`Spotify currently-playing failed with ${current.status}`);
  }

  const recent = await spotifyGet("/me/player/recently-played?limit=1", token);
  if (recent.ok) {
    const body = (await recent.json().catch(() => null)) as {
      items?: { track?: SpotifyItem; played_at?: string }[];
    } | null;
    const latest = body?.items?.[0];
    const track = toTrack(latest?.track ? { ...latest.track, type: "track" } : null);
    if (track && latest?.played_at) {
      return { status: "recent", track, playedAt: latest.played_at, sampledAt };
    }
  }

  return { status: "idle", sampledAt };
}

/**
 * The owner's Spotify playback, shared by every visitor for a few seconds so
 * page loads and polling never fan out into one Spotify call each.
 */
export async function getNowPlaying(): Promise<NowPlayingState> {
  if (!spotifyConfig().configured) {
    return { status: "unavailable", sampledAt: Date.now() };
  }

  if (cached && Date.now() - cached.sampledAt < NOW_PLAYING_TTL_MS) {
    return cached;
  }

  inFlight ??= fetchNowPlaying()
    .catch((error) => {
      console.error("Spotify now playing failed", error);
      return { status: "unavailable", sampledAt: Date.now() } as const;
    })
    .then((state) => {
      cached = state;
      return state;
    })
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

/** Drop cached tokens and playback, e.g. after connecting or disconnecting. */
export function resetSpotifyCache() {
  accessToken = null;
  cached = null;
}
