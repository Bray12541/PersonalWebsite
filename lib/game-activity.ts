import "server-only";

import { readControlSettings } from "@/lib/control";
import { db } from "@/lib/db";
import { ensureGameCatalog, matchCatalogGame } from "@/lib/game-catalog";
import { parseGameProcesses, type GameProcess } from "@/lib/game-processes";
import { runningProcesses, type RunningProcess } from "@/lib/processes";

// Detects which listed game is running on the PC that hosts this site. Only the
// matched title and cover ever leave this module: the process list itself is
// never exposed.

/** How long one detection is shared between visitors. */
const ACTIVITY_TTL_MS = 5_000;

export type GameActivity =
  | {
      status: "playing";
      title: string;
      coverUrl: string | null;
      startedAt: number;
      sampledAt: number;
    }
  | {
      status: "recent";
      title: string;
      coverUrl: string | null;
      endedAt: number;
      sampledAt: number;
    }
  | { status: "idle"; sampledAt: number }
  | { status: "unavailable"; sampledAt: number };

/** A detected game: from the owner's list or the automatic catalogue. */
type DetectedGame = { key: string; title: string; coverUrl: string | null };

type Session = { game: DetectedGame; startedAt: number };

let current: Session | null = null;
let last: { game: DetectedGame; endedAt: number } | null = null;
let gamesCache: {
  games: GameProcess[];
  profileId: string | null;
  loadedAt: number;
} | null = null;
/** Last time the current session row was written, to throttle updates. */
let lastWrite: { key: string; startedAt: number; at: number } | null = null;

/** How often an ongoing session's end time is saved. */
const SESSION_WRITE_MS = 60_000;
let cached: GameActivity | null = null;
let inFlight: Promise<GameActivity> | null = null;

async function listedGames() {
  if (gamesCache && Date.now() - gamesCache.loadedAt < 60_000) {
    return gamesCache;
  }

  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true, gameProcesses: true },
  });
  gamesCache = {
    games: parseGameProcesses(profile?.gameProcesses).games,
    profileId: profile?.id ?? null,
    loadedAt: Date.now(),
  };
  return gamesCache;
}

/**
 * Save a play session for the Recently Played panel. The game's process start
 * time identifies the session, so a site restart continues the same row.
 */
async function recordSession(
  profileId: string | null,
  session: Session,
  seenAt: number,
  force = false,
) {
  if (!profileId) return;
  const sameSession =
    lastWrite?.key === session.game.key &&
    lastWrite.startedAt === session.startedAt;
  if (!force && sameSession && seenAt - lastWrite!.at < SESSION_WRITE_MS) return;

  lastWrite = { key: session.game.key, startedAt: session.startedAt, at: seenAt };
  try {
    await db.gameSession.upsert({
      where: {
        profileId_gameKey_startedAt: {
          profileId,
          gameKey: session.game.key,
          startedAt: new Date(session.startedAt),
        },
      },
      create: {
        profileId,
        gameKey: session.game.key,
        title: session.game.title,
        coverUrl: session.game.coverUrl,
        startedAt: new Date(session.startedAt),
        endedAt: new Date(seenAt),
      },
      update: {
        title: session.game.title,
        coverUrl: session.game.coverUrl,
        endedAt: new Date(seenAt),
      },
    });
  } catch (error) {
    console.error(
      "Saving game session failed",
      error instanceof Error ? error.message : error,
    );
  }
}

/**
 * The game being played: a match from the owner's list wins (custom title and
 * cover); otherwise any game Discord's catalogue recognises. When several are
 * running, the most recently started one is shown.
 */
function findGame(
  running: RunningProcess[],
  listed: ReturnType<typeof parseGameProcesses>["games"],
) {
  let best: { game: DetectedGame; startedAt: number | null; fromList: boolean } | null =
    null;

  for (const proc of running) {
    const own = listed.find((entry) => entry.process === proc.name);
    const game: DetectedGame | null = own
      ? { key: `list:${own.process}`, title: own.title, coverUrl: own.coverUrl }
      : proc.path
        ? matchCatalogGame(proc.path)
        : null;
    if (!game) continue;

    const candidate = { game, startedAt: proc.startedAt, fromList: Boolean(own) };
    if (
      !best ||
      (candidate.fromList && !best.fromList) ||
      (candidate.fromList === best.fromList &&
        (candidate.startedAt ?? 0) > (best.startedAt ?? 0))
    ) {
      best = candidate;
    }
  }
  return best;
}

/**
 * Only processes with a visible window count as a game being played: games
 * such as Roblox leave their process running in the background after the
 * window is closed. If no process reports a window at all (the server can't
 * see the desktop), every process is used instead.
 */
function withWindows(running: RunningProcess[]) {
  const windowed = running.filter((proc) => proc.hasWindow);
  return windowed.length > 0 ? windowed : running;
}

export type RunningGame = {
  /** Lower-case executable name. */
  process: string;
  title: string;
  startedAt: number | null;
  path: string | null;
};

/**
 * Every recognised game that is running right now (one row per game), for the
 * hero's tasklist. Empty while games are paused from Personal Control.
 */
export async function runningGames(running: RunningProcess[]): Promise<RunningGame[]> {
  if (readControlSettings().pauseGames) return [];
  ensureGameCatalog();
  const { games } = await listedGames();

  const found = new Map<string, RunningGame>();
  for (const proc of withWindows(running)) {
    const own = games.find((entry) => entry.process === proc.name);
    const game = own
      ? { key: `list:${own.process}`, title: own.title }
      : proc.path
        ? matchCatalogGame(proc.path)
        : null;
    if (!game) continue;

    const seen = found.get(game.key);
    if (!seen || (proc.startedAt ?? Infinity) < (seen.startedAt ?? Infinity)) {
      found.set(game.key, {
        process: proc.name,
        title: game.title,
        startedAt: proc.startedAt,
        path: proc.path ?? null,
      });
    }
  }
  return [...found.values()];
}

async function detect(): Promise<GameActivity> {
  const sampledAt = Date.now();
  ensureGameCatalog();
  const { games, profileId } = await listedGames();

  const running = await runningProcesses();
  if (!running) return { status: "unavailable", sampledAt };

  const found = findGame(withWindows(running), games);

  if (found) {
    if (!current || current.game.key !== found.game.key) {
      if (current) {
        last = { game: current.game, endedAt: sampledAt };
        await recordSession(profileId, current, sampledAt, true);
      }
      current = { game: found.game, startedAt: found.startedAt ?? sampledAt };
    } else {
      // Keep the title and cover in step with edits in the admin.
      current = { ...current, game: found.game };
    }
    await recordSession(profileId, current, sampledAt);

    return {
      status: "playing",
      title: current.game.title,
      coverUrl: current.game.coverUrl,
      startedAt: current.startedAt,
      sampledAt,
    };
  }

  if (current) {
    last = { game: current.game, endedAt: sampledAt };
    await recordSession(profileId, current, sampledAt, true);
    current = null;
  }

  if (last) {
    return {
      status: "recent",
      title: last.game.title,
      coverUrl: last.game.coverUrl,
      endedAt: last.endedAt,
      sampledAt,
    };
  }

  return { status: "idle", sampledAt };
}

/** The live game on this PC, shared by every visitor for a few seconds. */
export async function getGameActivity(): Promise<GameActivity> {
  // Paused from Personal Control: show nothing live and record nothing.
  if (readControlSettings().pauseGames) {
    return { status: "idle", sampledAt: Date.now() };
  }

  if (cached && Date.now() - cached.sampledAt < ACTIVITY_TTL_MS) {
    return cached;
  }

  inFlight ??= detect()
    .catch((error: unknown) => {
      console.error(
        "Game detection failed",
        error instanceof Error ? error.message : error,
      );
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

/** Re-read the game list after the admin saves it. */
/**
 * Keep sampling while nobody is viewing the site, so every session is recorded.
 * Started once per server process from instrumentation.ts.
 */
let sampler: ReturnType<typeof setInterval> | null = null;
export function startGameSampler(intervalMs = 30_000) {
  if (sampler || process.platform !== "win32") return;
  sampler = setInterval(() => void getGameActivity(), intervalMs);
  sampler.unref?.();
  void getGameActivity();
}

export function resetGameActivityCache() {
  gamesCache = null;
  cached = null;
}
