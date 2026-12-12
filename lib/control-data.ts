import "server-only";

import { readControlSettings } from "@/lib/control";
import { db } from "@/lib/db";
import { getGameActivity } from "@/lib/game-activity";
import { getPresence, lastSeenText } from "@/lib/presence";
import { getNowPlaying } from "@/lib/spotify";
import { videoQueueState } from "@/lib/videos";
import { listParties } from "@/lib/watch-party";

// Reads and backups behind /api/control, for the Personal Control app only.

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export async function getControlSnapshot() {
  const now = Date.now();
  const today = startOfToday();
  const weekAgo = new Date(now - 7 * DAY_MS);
  const quarterHourAgo = new Date(now - 15 * 60 * 1000);

  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      displayName: true,
      accentColor: true,
      views: true,
      gameProcesses: true,
    },
  });

  const [
    visitorsToday,
    visitorsWeek,
    visitorsRecent,
    likesToday,
    likesTotal,
    guestbookToday,
    guestbookTotal,
    held,
    newestGuestbook,
    countries,
    videos,
    gamesToday,
    spotify,
    game,
    presence,
  ] = await Promise.all([
    db.visit.count({ where: { createdAt: { gte: today } } }),
    db.visit.count({ where: { createdAt: { gte: weekAgo } } }),
    db.visit.count({ where: { createdAt: { gte: quarterHourAgo } } }),
    db.like.count({ where: { createdAt: { gte: today } } }),
    db.like.count(),
    db.guestbookEntry.count({ where: { createdAt: { gte: today } } }),
    db.guestbookEntry.count(),
    db.guestbookEntry.findMany({
      where: { approved: false },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, name: true, message: true, heldReason: true, createdAt: true },
    }),
    db.guestbookEntry.findFirst({
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, approved: true, createdAt: true },
    }),
    db.visit.groupBy({
      by: ["country"],
      where: { createdAt: { gte: weekAgo }, country: { not: null } },
      _count: { _all: true },
    }),
    db.video.findMany({
      where: {
        OR: [
          { status: { in: ["uploading", "queued", "processing"] } },
          { status: "failed", updatedAt: { gte: new Date(now - DAY_MS) } },
        ],
      },
      orderBy: { createdAt: "asc" },
      take: 40,
      select: { id: true, title: true, status: true, progress: true, error: true },
    }),
    db.gameSession.findMany({
      where: { endedAt: { gte: today } },
      select: { title: true, startedAt: true, endedAt: true },
    }),
    getNowPlaying().catch(() => null),
    getGameActivity().catch(() => null),
    getPresence().catch(() => null),
  ]);

  // Minutes played today per game, counting only the part after midnight.
  const minutesByGame = new Map<string, number>();
  for (const session of gamesToday) {
    const start = Math.max(session.startedAt.getTime(), today.getTime());
    const minutes = Math.max(0, (session.endedAt.getTime() - start) / 60_000);
    minutesByGame.set(session.title, (minutesByGame.get(session.title) ?? 0) + minutes);
  }
  const topGame = [...minutesByGame.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const queue = videoQueueState();

  return {
    ok: true,
    now,
    profile: profile
      ? { displayName: profile.displayName, accentColor: profile.accentColor }
      : null,
    stats: {
      visitorsToday,
      visitorsWeek,
      visitorsLast15Min: visitorsRecent,
      totalViews: profile?.views ?? 0,
      likesToday,
      likesTotal,
      guestbookToday,
      guestbookTotal,
      heldCount: held.length,
    },
    held: held.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
    newestGuestbook: newestGuestbook
      ? { ...newestGuestbook, createdAt: newestGuestbook.createdAt.toISOString() }
      : null,
    nowShowing: {
      spotify:
        spotify && "track" in spotify
          ? { status: spotify.status, title: spotify.track.title, artist: spotify.track.artist }
          : { status: spotify?.status ?? "unavailable", title: null, artist: null },
      game:
        game && "title" in game
          ? { status: game.status, title: game.title }
          : { status: game?.status ?? "unavailable", title: null },
      presence: presence ? lastSeenText(presence) : null,
    },
    settings: readControlSettings(),
    parties: listParties(),
    videos: videos.map((video) => ({
      ...video,
      converting: queue.converting.includes(video.id),
      waiting: queue.waiting.includes(video.id),
    })),
    videoQueue: {
      paused: queue.paused,
      converting: queue.converting.length,
      waiting: queue.waiting.length,
    },
    countries: countries
      .map((row) => ({ country: row.country ?? "", visitors: row._count._all }))
      .sort((a, b) => b.visitors - a.visitors)
      .slice(0, 20),
    recap: {
      gameMinutesToday: Math.round([...minutesByGame.values()].reduce((a, b) => a + b, 0)),
      topGame: topGame ? { title: topGame[0], minutes: Math.round(topGame[1]) } : null,
    },
    gameProcesses: profile?.gameProcesses ?? "",
  };
}

// ---------------------------------------------------------------------------
// Backup and restore
// ---------------------------------------------------------------------------

// Everything except login sessions, in an order where parents come first.
const TABLES = [
  "owner",
  "profile",
  "socialLink",
  "galleryPhoto",
  "guestbookEntry",
  "gameSession",
  "video",
  "like",
  "visit",
  "movieSuggestion",
  "post",
] as const;
type Table = (typeof TABLES)[number];

const BACKUP_FORMAT = "personal-backup-1";

type Delegate = {
  findMany: () => Promise<Record<string, unknown>[]>;
  deleteMany: () => Promise<unknown>;
  createMany: (args: { data: Record<string, unknown>[] }) => Promise<unknown>;
};

function delegate(client: unknown, table: Table) {
  return (client as Record<Table, Delegate>)[table];
}

/** Dates and BigInts are tagged so the restore gets the same types back. */
function encode(this: Record<string, unknown>, key: string, value: unknown) {
  const raw = this[key];
  if (raw instanceof Date) return { $date: raw.toISOString() };
  if (typeof raw === "bigint") return { $bigint: raw.toString() };
  return value;
}

function decode(_key: string, value: unknown) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && typeof record.$date === "string") return new Date(record.$date);
    if (keys.length === 1 && typeof record.$bigint === "string") return BigInt(record.$bigint);
  }
  return value;
}

export async function exportBackup() {
  const tables: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    tables[table] = await delegate(db, table).findMany();
  }
  return JSON.stringify(
    { format: BACKUP_FORMAT, createdAt: new Date(), tables },
    encode,
  );
}

/** Replace every table with the backup's rows, all or nothing. */
export async function restoreBackup(data: Record<string, unknown>) {
  // Re-parse with the reviver so tagged dates and BigInts come back typed.
  const backup = JSON.parse(JSON.stringify(data), decode) as {
    format?: unknown;
    tables?: Record<string, unknown>;
  };
  if (backup.format !== BACKUP_FORMAT || !backup.tables) {
    throw new Error("This file isn't a Personal backup.");
  }
  const tables = backup.tables;
  for (const table of TABLES) {
    if (!Array.isArray(tables[table])) throw new Error(`The backup has no ${table} table.`);
  }
  if ((tables.owner as unknown[]).length === 0) {
    throw new Error("The backup has no owner account; refusing to restore it.");
  }

  const counts: Record<string, number> = {};
  await db.$transaction(
    async (tx) => {
      // Deleting the owner also signs out every session (cascade).
      await tx.session.deleteMany();
      for (const table of [...TABLES].reverse()) {
        await delegate(tx, table).deleteMany();
      }
      for (const table of TABLES) {
        const rows = tables[table] as Record<string, unknown>[];
        if (rows.length > 0) await delegate(tx, table).createMany({ data: rows });
        counts[table] = rows.length;
      }
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
  return counts;
}
