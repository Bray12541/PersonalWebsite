import "server-only";

import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { readControlSettings } from "@/lib/control";
import { db } from "@/lib/db";
import { appOrigin, requestOrigin } from "@/lib/discord";
import { mediaRemote } from "@/lib/media";
import { freshPcReport } from "@/lib/pc-report";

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
const NOW_PLAYING_TTL_MS = 10_000;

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
  // Read from the Spotify desktop app's window title while the API is out of
  // reach: title and artist only, no artwork or progress.
  | { status: "desktop"; track: NowPlayingTrack; sampledAt: number }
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

/** How often "recently played" may be asked; it only changes per song. */
const RECENT_TTL_MS = 60_000;

let lastPlayed: { track: NowPlayingTrack; playedAt: string } | null = null;
let recentCheckedAt = 0;
// Spotify can ask us to stay away for hours. Remember that across restarts:
// asking again early only extends the ban.
const BACKOFF_FILE = path.join(os.tmpdir(), "personal-spotify-backoff.json");

function readBlockedUntil() {
  try {
    const value = Number(JSON.parse(readFileSync(BACKOFF_FILE, "utf8")).until);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

let blockedUntil = readBlockedUntil();
let savedTrackKey: string | null = null;

/** Spotify said "too many requests": stay quiet for as long as it asks. */
function backOff(response: Response) {
  const seconds = Number(response.headers.get("retry-after"));
  const wait = Number.isFinite(seconds) && seconds > 0 ? seconds : 60;
  blockedUntil = Date.now() + Math.min(Math.max(wait, 30), 86_400) * 1000;
  try {
    writeFileSync(BACKOFF_FILE, JSON.stringify({ until: blockedUntil }));
  } catch {
    // Not fatal: the pause still holds for this process.
  }
  console.error(`Spotify rate limited; pausing for ${Math.round(wait)}s`);
}

function remember(track: NowPlayingTrack, playedAt: string) {
  if (lastPlayed && new Date(lastPlayed.playedAt) > new Date(playedAt)) return;
  lastPlayed = { track, playedAt };

  // Persist it as the profile's saved track, so the card still shows the
  // latest song after a restart or while Spotify is rate limiting.
  // Artwork in the key, so an API answer upgrades a desktop-app guess.
  const key = `${track.title}|${track.artist}|${track.artworkUrl ? 1 : 0}`;
  if (key === savedTrackKey) return;
  savedTrackKey = key;
  void db.profile
    .updateMany({
      data: {
        nowPlayingTitle: track.title.slice(0, 120),
        nowPlayingArtist: track.artist.slice(0, 120) || null,
        nowPlayingArtworkUrl: track.artworkUrl,
        nowPlayingUrl: track.url,
      },
    })
    .catch((error) => {
      savedTrackKey = null;
      console.error("Saving the last Spotify track failed", error);
    });
}

const execFileAsync = promisify(execFile);

/*
 * While the Web API is rate limited or unreachable, the site (which runs on
 * the owner's PC) asks Windows what the Spotify desktop app is playing: the
 * media session gives title, artist, album, play state and position. Windows
 * will not hand the cover over to PowerShell, so artwork comes from Apple's
 * public iTunes search, matched on artist and title. If the media session is
 * unavailable, the app's window title ("Artist - Song") is the last resort.
 */

const MEDIA_SESSION_SCRIPT = [
  "$ErrorActionPreference='Stop'",
  "Add-Type -AssemblyName System.Runtime.WindowsRuntime",
  "$m=[System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'}|Select-Object -First 1",
  "function Await($o,[Type]$t){$k=$m.MakeGenericMethod($t).Invoke($null,@($o));$null=$k.Wait(4000);$k.Result}",
  "$T=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]",
  "$P=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]",
  "$g=Await ($T::RequestAsync()) $T",
  "$s=$g.GetSessions()|Where-Object{$_.SourceAppUserModelId -match 'spotify'}|Select-Object -First 1",
  "if(-not $s){'{}';exit}",
  "$p=Await ($s.TryGetMediaPropertiesAsync()) $P",
  "$l=$s.GetTimelineProperties()",
  "@{title=$p.Title;artist=$p.Artist;album=$p.AlbumTitle;status=[string]$s.GetPlaybackInfo().PlaybackStatus;position=[long]$l.Position.TotalMilliseconds;duration=[long]$l.EndTime.TotalMilliseconds;updated=$l.LastUpdatedTime.ToUnixTimeMilliseconds()}|ConvertTo-Json -Compress",
].join("\n");

type MediaSession = {
  title?: string;
  artist?: string;
  album?: string;
  status?: string;
  position?: number;
  duration?: number;
  updated?: number;
};

async function powershell(script: string) {
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, timeout: 8_000 },
  );
  return stdout.trim();
}

async function mediaSession(): Promise<MediaSession | null> {
  if (mediaRemote()) {
    const media = freshPcReport()?.media;
    return media?.title && media.artist ? media : null;
  }
  if (process.platform !== "win32") return null;
  try {
    const value = JSON.parse(await powershell(MEDIA_SESSION_SCRIPT)) as MediaSession;
    return value.title && value.artist ? value : null;
  } catch {
    return null;
  }
}

/** Titles the desktop app shows when nothing (or an ad) is playing. */
const IDLE_WINDOW_TITLES = new Set([
  "spotify",
  "spotify free",
  "spotify premium",
  "advertisement",
]);

async function windowTitleTrack(): Promise<{ title: string; artist: string } | null> {
  if (process.platform !== "win32" && !mediaRemote()) return null;
  try {
    const windowTitle = mediaRemote()
      ? (freshPcReport()?.spotifyWindowTitle ?? "").trim()
      : await powershell(
          "Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1 -ExpandProperty MainWindowTitle",
        );
    if (!windowTitle || IDLE_WINDOW_TITLES.has(windowTitle.toLowerCase())) return null;
    const separator = windowTitle.indexOf(" - ");
    if (separator <= 0) return null;
    const artist = windowTitle.slice(0, separator).trim();
    const title = windowTitle.slice(separator + 3).trim();
    return artist && title ? { title, artist } : null;
  } catch {
    return null;
  }
}

const artworkCache = new Map<string, string | null>();

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Cover art for a song from the iTunes search API, cached per song. */
async function lookupArtwork(artist: string, title: string, album: string | null) {
  const key = normalize(`${artist}|${title}|${album ?? ""}`);
  if (artworkCache.has(key)) return artworkCache.get(key) ?? null;

  let artwork: string | null = null;
  try {
    const term = `${artist} ${title}`.slice(0, 200);
    const response = await fetch(
      `https://itunes.apple.com/search?entity=song&limit=10&term=${encodeURIComponent(term)}`,
      { cache: "no-store", signal: AbortSignal.timeout(5_000) },
    );
    if (response.ok) {
      const body = (await response.json().catch(() => null)) as {
        results?: {
          artistName?: string;
          trackName?: string;
          collectionName?: string;
          artworkUrl100?: string;
        }[];
      } | null;
      const wantArtist = normalize(artist);
      const wantAlbum = normalize(album ?? "");
      const wantTitle = normalize(title).split(" ")[0] ?? "";
      const candidates = (body?.results ?? []).filter((result) => {
        const got = normalize(result.artistName ?? "");
        return got && (got.includes(wantArtist) || wantArtist.includes(got));
      });
      const best =
        candidates.find((r) => wantAlbum && normalize(r.collectionName ?? "") === wantAlbum) ??
        candidates.find((r) => normalize(r.trackName ?? "").startsWith(wantTitle)) ??
        candidates[0];
      const url = best?.artworkUrl100;
      if (url && /^https:\/\/[a-z0-9.-]+\.mzstatic\.com\//i.test(url)) {
        artwork = url.replace(/\/\d+x\d+bb\.(jpg|png)$/i, "/600x600bb.$1");
      }
    }
  } catch {
    artwork = null;
  }

  if (artworkCache.size > 300) artworkCache.clear();
  artworkCache.set(key, artwork);
  return artwork;
}

function searchUrl(artist: string, title: string) {
  return `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${title}`)}`;
}

async function fallbackState(sampledAt: number): Promise<NowPlayingState> {
  const session = await mediaSession();
  if (session?.title && session.artist) {
    const status = session.status === "Playing" ? "playing" : session.status === "Paused" ? "paused" : null;
    if (status) {
      const album = session.album?.trim() || null;
      const track: NowPlayingTrack = {
        title: session.title.slice(0, 200),
        artist: session.artist.slice(0, 200),
        album,
        artworkUrl: await lookupArtwork(session.artist, session.title, album),
        url: searchUrl(session.artist, session.title),
        durationMs: Math.max(0, session.duration ?? 0),
      };
      remember(track, new Date(sampledAt).toISOString());

      // Position is as of `updated`; move it on to now while playing.
      const since = status === "playing" && session.updated ? Math.max(0, sampledAt - session.updated) : 0;
      const progressMs = Math.max(0, (session.position ?? 0) + since);
      if (track.durationMs > 0) {
        return {
          status,
          track,
          progressMs: Math.min(track.durationMs, progressMs),
          sampledAt,
        };
      }
      return { status: "desktop", track, sampledAt };
    }
  }

  const fromTitle = await windowTitleTrack();
  if (fromTitle) {
    const track: NowPlayingTrack = {
      ...fromTitle,
      album: null,
      artworkUrl: await lookupArtwork(fromTitle.artist, fromTitle.title, null),
      url: searchUrl(fromTitle.artist, fromTitle.title),
      durationMs: 0,
    };
    remember(track, new Date(sampledAt).toISOString());
    return { status: "desktop", track, sampledAt };
  }

  return lastPlayedState(sampledAt);
}

function lastPlayedState(sampledAt: number): NowPlayingState {
  return lastPlayed
    ? { status: "recent", ...lastPlayed, sampledAt }
    : { status: "idle", sampledAt };
}

async function fetchNowPlaying(): Promise<NowPlayingState> {
  const sampledAt = Date.now();
  if (sampledAt < blockedUntil) return fallbackState(sampledAt);

  const token = await getAccessToken();
  if (!token) {
    const fallback = await fallbackState(sampledAt);
    return fallback.status === "idle" ? { status: "unavailable", sampledAt } : fallback;
  }

  const current = await spotifyGet(
    "/me/player/currently-playing?additional_types=track,episode",
    token,
  );

  if (current.status === 401) {
    accessToken = null;
    return { status: "unavailable", sampledAt };
  }

  if (current.status === 429) {
    backOff(current);
    return fallbackState(sampledAt);
  }

  if (current.ok && current.status !== 204) {
    const body = (await current.json().catch(() => null)) as {
      is_playing?: boolean;
      progress_ms?: number | null;
      item?: SpotifyItem | null;
    } | null;
    const track = toTrack(body?.item);

    if (track) {
      remember(track, new Date(sampledAt).toISOString());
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

  if (sampledAt - recentCheckedAt < RECENT_TTL_MS) return lastPlayedState(sampledAt);
  recentCheckedAt = sampledAt;

  const recent = await spotifyGet("/me/player/recently-played?limit=1", token);
  if (recent.status === 429) {
    backOff(recent);
  } else if (recent.ok) {
    const body = (await recent.json().catch(() => null)) as {
      items?: { track?: SpotifyItem; played_at?: string }[];
    } | null;
    const latest = body?.items?.[0];
    const track = toTrack(latest?.track ? { ...latest.track, type: "track" } : null);
    if (track && latest?.played_at) remember(track, latest.played_at);
  }

  return lastPlayedState(sampledAt);
}

/**
 * The owner's Spotify playback, shared by every visitor for a few seconds so
 * page loads and polling never fan out into one Spotify call each.
 */
export async function getNowPlaying(): Promise<NowPlayingState> {
  if (!spotifyConfig().configured) {
    return { status: "unavailable", sampledAt: Date.now() };
  }

  // Paused from Personal Control: nothing live until it is switched back on.
  if (readControlSettings().hideSpotify) {
    return { status: "idle", sampledAt: Date.now() };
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
  lastPlayed = null;
  recentCheckedAt = 0;
  blockedUntil = 0;
  savedTrackKey = null;
}
