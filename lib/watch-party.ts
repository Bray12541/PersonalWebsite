import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { readControlSettings } from "@/lib/control";
import { filterGuestbookMessage } from "@/lib/guestbook-filter";

// Watch parties: friends watch one public movie in sync. Rooms live only in
// memory (nothing is saved) and disappear once everyone has left. Guests pick
// a nickname, never an account. The host is the remote: play, pause and seek
// come from them (or from anyone, if the host allows pausing), everyone else
// follows. There is no chat and there are no reactions, on purpose.

const MAX_ROOMS = 25;
const MAX_MEMBERS = 8;
const MAX_ROOMS_PER_VISITOR = 2;
/** A guest who hasn't checked in for this long has left. */
const MEMBER_TIMEOUT_MS = 20_000;
/** An empty room is kept this long, so a reload doesn't end the party. */
const EMPTY_ROOM_MS = 60_000;
const COUNTDOWN_MS = 3_500;
/** One "wait for me" per guest per this long, so it can't be spammed. */
const WAIT_COOLDOWN_MS = 45_000;
const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

type Member = {
  id: string;
  tokenHash: Buffer;
  nickname: string;
  visitor: string;
  joinedAt: number;
  seenAt: number;
  lastWaitAt: number;
};

type Room = {
  code: string;
  videoId: string;
  title: string;
  durationSec: number | null;
  createdAt: number;
  emptySince: number | null;
  hostId: string;
  members: Map<string, Member>;
  /** Removed guests (hashed visitor ids) can't come back to this room. */
  banned: Set<string>;
  playing: boolean;
  /** Position in seconds at server time `at` (in the future during a countdown). */
  position: number;
  at: number;
  waitingFor: string | null;
  resumeAfterWait: boolean;
  anyoneCanPause: boolean;
};

const holder = globalThis as typeof globalThis & { __watchParties?: Map<string, Room> };
const rooms = (holder.__watchParties ??= new Map<string, Room>());

export type PartyError = { ok: false; error: string; gone?: boolean };
type Ok<T> = { ok: true } & T;

const fail = (error: string, gone = false): PartyError => ({ ok: false, error, gone });

export function partiesEnabled() {
  return !readControlSettings().partiesOff;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest();
}

function newCode() {
  const bytes = randomBytes(10);
  let code = "";
  for (let index = 0; index < 10; index += 1) {
    code += CODE_ALPHABET[bytes[index]! % CODE_ALPHABET.length];
    if (index === 4) code += "-";
  }
  return code;
}

export function validPartyCode(code: string) {
  return /^[a-z2-9]{5}-[a-z2-9]{5}$/.test(code);
}

function cleanNickname(input: string): { ok: true; name: string } | PartyError {
  const name = input.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (name.length < 1) return fail("Pick a nickname.");
  if (name.length > 20) return fail("Keep your nickname under 20 characters.");
  if (/https?:|www\.|\.(com|net|org|gg|xyz|io|ly)\b|discord\.gg/i.test(name)) {
    return fail("Nicknames can't contain links.");
  }
  const verdict = filterGuestbookMessage(name, "watch party");
  if (verdict.action !== "allow") return fail("Please pick a different nickname.");
  return { ok: true, name };
}

function uniqueNickname(room: Room, name: string) {
  const taken = new Set([...room.members.values()].map((member) => member.nickname.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let suffix = 2; suffix < 100; suffix += 1) {
    const candidate = `${name.slice(0, 17)} ${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${name.slice(0, 14)} ${randomBytes(2).toString("hex")}`;
}

function currentPosition(room: Room, now = Date.now()) {
  const position = room.playing ? room.position + Math.max(0, now - room.at) / 1000 : room.position;
  return room.durationSec ? Math.min(position, room.durationSec) : position;
}

/** Drop guests who stopped checking in, hand the remote on, end empty rooms. */
function sweep(now = Date.now()) {
  for (const [code, room] of rooms) {
    for (const [id, member] of room.members) {
      if (now - member.seenAt > MEMBER_TIMEOUT_MS) removeMember(room, id, now);
    }
    if (room.members.size === 0) {
      room.emptySince ??= now;
      if (now - room.emptySince > EMPTY_ROOM_MS) rooms.delete(code);
    } else {
      room.emptySince = null;
    }
  }
}

function removeMember(room: Room, id: string, now = Date.now()) {
  room.members.delete(id);
  if (room.waitingFor === id) room.waitingFor = null;
  if (room.hostId === id) {
    // The guest who has been here longest gets the remote.
    const next = [...room.members.values()].sort((a, b) => a.joinedAt - b.joinedAt)[0];
    room.hostId = next?.id ?? "";
  }
  if (room.members.size === 0) {
    room.position = currentPosition(room, now);
    room.playing = false;
    room.at = now;
  }
}

function addMember(room: Room, nickname: string, visitor: string, now: number) {
  const token = randomBytes(18).toString("base64url");
  const member: Member = {
    id: randomBytes(6).toString("hex"),
    tokenHash: hashToken(token),
    nickname: uniqueNickname(room, nickname),
    visitor,
    joinedAt: now,
    seenAt: now,
    lastWaitAt: 0,
  };
  room.members.set(member.id, member);
  room.emptySince = null;
  return { memberId: member.id, token, nickname: member.nickname };
}

export function createParty(
  video: { id: string; title: string; durationSec: number | null },
  nicknameInput: string,
  visitor: string,
): Ok<{ code: string; memberId: string; token: string }> | PartyError {
  if (!partiesEnabled()) return fail("Watch parties are turned off right now.");
  const nickname = cleanNickname(nicknameInput);
  if (!nickname.ok) return nickname;
  const now = Date.now();
  sweep(now);
  if (rooms.size >= MAX_ROOMS) return fail("Too many parties are running. Try again later.");
  const mine = [...rooms.values()].filter((room) =>
    [...room.members.values()].some((member) => member.visitor === visitor && member.id === room.hostId),
  ).length;
  if (mine >= MAX_ROOMS_PER_VISITOR) return fail("You're already hosting parties. Close one first.");

  let code = newCode();
  while (rooms.has(code)) code = newCode();
  const room: Room = {
    code,
    videoId: video.id,
    title: video.title,
    durationSec: video.durationSec,
    createdAt: now,
    emptySince: null,
    hostId: "",
    members: new Map(),
    banned: new Set(),
    playing: false,
    position: 0,
    at: now,
    waitingFor: null,
    resumeAfterWait: false,
    anyoneCanPause: false,
  };
  const member = addMember(room, nickname.name, visitor, now);
  room.hostId = member.memberId;
  rooms.set(code, room);
  return { ok: true, code, memberId: member.memberId, token: member.token };
}

export function joinParty(
  code: string,
  nicknameInput: string,
  visitor: string,
): Ok<{ memberId: string; token: string }> | PartyError {
  if (!partiesEnabled()) return fail("Watch parties are turned off right now.", true);
  sweep();
  const room = rooms.get(code);
  if (!room) return fail("This party has ended.", true);
  if (room.banned.has(visitor)) return fail("The host removed you from this party.", true);
  if (room.members.size >= MAX_MEMBERS) return fail(`This party is full (${MAX_MEMBERS} people).`);
  const nickname = cleanNickname(nicknameInput);
  if (!nickname.ok) return nickname;
  const member = addMember(room, nickname.name, visitor, Date.now());
  if (!room.hostId) room.hostId = member.memberId;
  return { ok: true, memberId: member.memberId, token: member.token };
}

/** The room's video id, for the party page (null once it has ended). */
export function partyVideoId(code: string) {
  sweep();
  return partiesEnabled() ? (rooms.get(code)?.videoId ?? null) : null;
}

function authenticate(code: string, memberId: string, token: string) {
  if (!partiesEnabled()) return fail("Watch parties were turned off.", true);
  sweep();
  const room = rooms.get(code);
  if (!room) return fail("This party has ended.", true);
  const member = room.members.get(memberId);
  if (!member) return fail("You left this party.", true);
  const given = hashToken(token);
  if (given.length !== member.tokenHash.length || !timingSafeEqual(given, member.tokenHash)) {
    return fail("You left this party.", true);
  }
  member.seenAt = Date.now();
  return { ok: true as const, room, member };
}

function view(room: Room, member: Member) {
  const now = Date.now();
  const waiting = room.waitingFor ? room.members.get(room.waitingFor) : null;
  return {
    ok: true as const,
    serverNow: now,
    you: member.id,
    host: room.hostId,
    playing: room.playing,
    position: room.position,
    at: room.at,
    anyoneCanPause: room.anyoneCanPause,
    waiting: waiting ? { id: waiting.id, nickname: waiting.nickname } : null,
    waitCooldown: Math.max(0, member.lastWaitAt + WAIT_COOLDOWN_MS - now),
    members: [...room.members.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((guest) => ({ id: guest.id, nickname: guest.nickname })),
  };
}

export type PartyView = ReturnType<typeof view>;

export type PartyOp =
  | { op: "state" }
  | { op: "play" }
  | { op: "pause" }
  | { op: "seek"; position: number }
  | { op: "countdown" }
  | { op: "wait" }
  | { op: "back" }
  | { op: "pass"; to: string }
  | { op: "remove"; to: string }
  | { op: "allowPause"; on: boolean }
  | { op: "leave" };

export function partyAction(code: string, memberId: string, token: string, action: PartyOp): PartyView | PartyError | { ok: true; left: true } {
  const auth = authenticate(code, memberId, token);
  if (!auth.ok) return auth;
  const { room, member } = auth;
  const now = Date.now();
  const isHost = room.hostId === member.id;
  const hostOnly = () => (isHost ? null : fail("Only the host can do that."));

  const startCountdown = () => {
    room.position = currentPosition(room, now);
    room.playing = true;
    room.at = now + COUNTDOWN_MS;
    room.waitingFor = null;
  };

  switch (action.op) {
    case "state":
      break;
    case "play":
    case "pause": {
      if (!isHost && !room.anyoneCanPause) return fail("Only the host can play or pause.");
      room.position = currentPosition(room, now);
      room.playing = action.op === "play";
      room.at = now;
      if (action.op === "play") room.waitingFor = null;
      break;
    }
    case "seek": {
      const denied = hostOnly();
      if (denied) return denied;
      const limit = room.durationSec ?? Number.MAX_SAFE_INTEGER;
      room.position = Math.max(0, Math.min(action.position, limit));
      // A seek during a countdown starts playing straight away from there.
      room.at = now;
      break;
    }
    case "countdown": {
      const denied = hostOnly();
      if (denied) return denied;
      startCountdown();
      break;
    }
    case "wait": {
      if (room.waitingFor) return fail("The movie is already paused for someone.");
      if (now - member.lastWaitAt < WAIT_COOLDOWN_MS) return fail("You just asked to wait. Give it a moment.");
      member.lastWaitAt = now;
      room.position = currentPosition(room, now);
      room.resumeAfterWait = room.playing;
      room.playing = false;
      room.at = now;
      room.waitingFor = member.id;
      break;
    }
    case "back": {
      if (room.waitingFor !== member.id) break;
      room.waitingFor = null;
      if (room.resumeAfterWait) startCountdown();
      break;
    }
    case "pass": {
      const denied = hostOnly();
      if (denied) return denied;
      if (!room.members.has(action.to)) return fail("They've left the party.");
      room.hostId = action.to;
      break;
    }
    case "remove": {
      const denied = hostOnly();
      if (denied) return denied;
      const target = room.members.get(action.to);
      if (!target || target.id === member.id) break;
      room.banned.add(target.visitor);
      removeMember(room, target.id, now);
      break;
    }
    case "allowPause": {
      const denied = hostOnly();
      if (denied) return denied;
      room.anyoneCanPause = action.on;
      break;
    }
    case "leave":
      removeMember(room, member.id, now);
      return { ok: true, left: true };
  }
  return view(room, member);
}

/** Live rooms for Personal Control (nicknames only, never visitor ids). */
export function listParties() {
  sweep();
  const now = Date.now();
  return [...rooms.values()].map((room) => ({
    code: room.code,
    title: room.title,
    createdAt: room.createdAt,
    playing: room.playing && room.at <= now,
    position: Math.round(currentPosition(room, now)),
    host: room.members.get(room.hostId)?.nickname ?? null,
    members: [...room.members.values()].map((member) => member.nickname),
  }));
}

/** End one party, or every party with no code. */
export function closeParties(code?: string) {
  if (code) return rooms.delete(code) ? 1 : 0;
  const count = rooms.size;
  rooms.clear();
  return count;
}
