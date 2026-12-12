"use client";

import { Check, Copy, Crown, Hourglass, LogOut, Play, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { ThemeText } from "@/components/public/ThemeText";
import { Button, buttonVariants } from "@/components/ui/button";

// A watch party (lib/watch-party.ts): everyone's player follows the room.
// The host's play, pause and seeks drive it; guests can ask the room to wait.
// The room is polled once a second; the server clock keeps players in step.

type Creds = { code: string; memberId: string; token: string };

type PartyView = {
  ok: true;
  serverNow: number;
  you: string;
  host: string;
  playing: boolean;
  position: number;
  at: number;
  anyoneCanPause: boolean;
  waiting: { id: string; nickname: string } | null;
  waitCooldown: number;
  members: { id: string; nickname: string }[];
};

type Answer =
  | PartyView
  | { ok: true; left: true }
  | { ok: true; code?: string; memberId: string; token: string }
  | { ok: false; error: string; gone?: boolean };

const POLL_MS = 1_000;
const HEARTBEAT_MS = 20_000;
const NICK_KEY = "party:nickname";
const credKey = (code: string) => `party:${code}`;

function isView(answer: Answer): answer is PartyView {
  return answer.ok && "serverNow" in answer;
}

export function PartyRoom({
  mode,
  code: initialCode,
  videoId,
  title,
  src,
  type,
  poster,
}: {
  mode: "create" | "join";
  code?: string;
  videoId: string;
  title: string;
  src: string;
  type: string;
  poster?: string;
}) {
  const [ready, setReady] = useState(false);
  const [creds, setCreds] = useState<Creds | null>(null);
  const [nickname, setNickname] = useState("");
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<PartyView | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const viewRef = useRef<PartyView | null>(null);
  const credsRef = useRef<Creds | null>(null);
  const offsetRef = useRef(0);
  const bestRtt = useRef(Number.POSITIVE_INFINITY);
  const ourSeek = useRef(false);
  /** While this viewer's own play, pause or seek is on its way, don't undo it. */
  const holdUntil = useRef(0);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      setNickname(localStorage.getItem(NICK_KEY) ?? "");
      if (initialCode) {
        const saved = sessionStorage.getItem(credKey(initialCode));
        const parsed = saved ? (JSON.parse(saved) as Creds) : null;
        if (parsed?.code === initialCode && parsed.memberId && parsed.token) {
          credsRef.current = parsed;
          setCreds(parsed);
        }
      }
    } catch {
      // Storage can be blocked; the visitor just joins again.
    }
    setReady(true);
  }, [initialCode]);

  const flash = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3_500);
  }, []);

  const call = useCallback(async (body: object): Promise<Answer> => {
    const sent = Date.now();
    try {
      const response = await fetch("/api/party", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const data = (await response.json()) as Answer;
      const received = Date.now();
      if (isView(data)) {
        // Trust the fastest round trips most for the server clock.
        const rtt = received - sent;
        if (rtt < 120 || rtt <= bestRtt.current * 1.5) {
          offsetRef.current = data.serverNow - (sent + rtt / 2);
          bestRtt.current = Math.min(bestRtt.current, rtt);
        }
      }
      return data;
    } catch {
      return { ok: false, error: "The site didn't answer. Check your connection." };
    }
  }, []);

  /** Make this player match the room. */
  const apply = useCallback(() => {
    const video = videoRef.current;
    const room = viewRef.current;
    if (!video || !room) return;
    const now = Date.now() + offsetRef.current;
    const counting = room.playing && now < room.at;
    setCountdown(counting ? Math.ceil((room.at - now) / 1000) : null);
    if (video.readyState < 1 || video.seeking || Date.now() < holdUntil.current) return;

    const shouldPlay = room.playing && !counting;
    let target = shouldPlay ? room.position + (now - room.at) / 1000 : room.position;
    if (Number.isFinite(video.duration)) target = Math.min(target, video.duration);
    const drift = video.currentTime - target;

    if (Math.abs(drift) > (shouldPlay ? 1.5 : 0.4)) {
      ourSeek.current = true;
      video.currentTime = target;
      video.playbackRate = 1;
    } else if (shouldPlay && Math.abs(drift) > 0.25) {
      // Small drift: catch up gently instead of jumping.
      video.playbackRate = drift > 0 ? 0.95 : 1.05;
    } else {
      video.playbackRate = 1;
    }

    if (shouldPlay && video.paused && !video.ended) {
      video.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
    } else if (!shouldPlay && !video.paused) {
      video.pause();
    }
  }, []);

  const leaveRoom = useCallback((message: string) => {
    const current = credsRef.current;
    if (current) {
      try {
        sessionStorage.removeItem(credKey(current.code));
      } catch {}
    }
    credsRef.current = null;
    viewRef.current = null;
    setCreds(null);
    setView(null);
    setEnded(message);
    videoRef.current?.pause();
  }, []);

  const act = useCallback(
    async (op: Record<string, unknown>) => {
      const current = credsRef.current;
      if (!current) return;
      const quiet = op.op === "state";
      if (!quiet) setBusy(true);
      const data = await call({ action: "act", ...current, op });
      if (!quiet) {
        setBusy(false);
        holdUntil.current = 0;
      }
      if (credsRef.current !== current) return;
      if (!data.ok) {
        if (data.gone) leaveRoom(data.error);
        else if (!quiet) flash(data.error);
        return;
      }
      if ("left" in data) {
        leaveRoom("You left the party.");
        return;
      }
      if (isView(data)) {
        viewRef.current = data;
        setView(data);
        apply();
      }
    },
    [apply, call, flash, leaveRoom],
  );

  // Check in with the room, and keep the player in step between check-ins.
  useEffect(() => {
    if (!creds) return;
    let inFlight = false;
    const poll = async () => {
      if (inFlight) return;
      inFlight = true;
      await act({ op: "state" });
      inFlight = false;
    };
    void poll();
    const polling = setInterval(poll, POLL_MS);
    const ticking = setInterval(apply, 250);
    return () => {
      clearInterval(polling);
      clearInterval(ticking);
    };
  }, [creds, act, apply]);

  // What this viewer does with the player's own controls.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !creds) return;

    const wanted = () => {
      const room = viewRef.current;
      if (!room) return null;
      const now = Date.now() + offsetRef.current;
      return room.playing && now >= room.at;
    };
    const can = (kind: "play" | "seek") => {
      const room = viewRef.current;
      return Boolean(room && (room.host === room.you || (kind === "play" && room.anyoneCanPause)));
    };
    const send = (op: Record<string, unknown>) => {
      holdUntil.current = Date.now() + 3_000;
      void act(op);
    };
    const refuse = () => {
      flash(viewRef.current?.anyoneCanPause ? "Only the host can skip around." : "Only the host controls the movie.");
      apply();
    };

    const onPlay = () => {
      const should = wanted();
      if (should === null || should) return;
      if (can("play")) send({ op: "play" });
      else refuse();
    };
    const onPause = () => {
      const should = wanted();
      if (should === null || !should || video.ended) return;
      if (can("play")) send({ op: "pause" });
      else refuse();
    };
    const onSeeked = () => {
      if (ourSeek.current) {
        ourSeek.current = false;
        return;
      }
      if (!viewRef.current) return;
      if (can("seek")) send({ op: "seek", position: video.currentTime });
      else refuse();
    };

    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("loadedmetadata", apply);
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("loadedmetadata", apply);
    };
  }, [creds, act, apply, flash]);

  // "Watching now" counts, like the normal player.
  useEffect(() => {
    if (!creds) return;
    const ping = (playing: boolean) => {
      const video = videoRef.current;
      fetch("/movies/watching", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: videoId,
          playing,
          time: video?.currentTime ?? 0,
          duration: video && Number.isFinite(video.duration) ? video.duration : null,
        }),
        keepalive: !playing,
      }).catch(() => {});
    };
    const beat = setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) ping(true);
    }, HEARTBEAT_MS);
    return () => {
      clearInterval(beat);
      ping(false);
    };
  }, [creds, videoId]);

  async function enter(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      localStorage.setItem(NICK_KEY, nickname.trim());
    } catch {}
    const data =
      mode === "create" && !initialCode
        ? await call({ action: "create", videoId, nickname })
        : await call({ action: "join", code: initialCode, nickname });
    setPending(false);
    if (!data.ok) {
      if (data.gone) setEnded(data.error);
      else setError(data.error);
      return;
    }
    if (!("memberId" in data)) return;
    const code = ("code" in data && data.code) || initialCode;
    if (!code) return;
    const next: Creds = { code, memberId: data.memberId, token: data.token };
    try {
      sessionStorage.setItem(credKey(code), JSON.stringify(next));
    } catch {}
    if (mode === "create") window.history.replaceState(null, "", `/party/${code}`);
    credsRef.current = next;
    setEnded(null);
    setCreds(next);
  }

  async function copyInvite() {
    const link = `${window.location.origin}/party/${creds?.code ?? initialCode}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      window.prompt("Copy this invite link:", link);
    }
  }

  const isHost = Boolean(view && view.host === view.you);
  const waitingIsYou = Boolean(view?.waiting && view.waiting.id === view.you);
  // apply() clears the countdown once the start time has passed.
  const roomPlaying = Boolean(view?.playing && countdown === null);

  let status: string;
  if (!view) status = "Connecting…";
  else if (countdown !== null) status = `Starting in ${countdown}…`;
  else if (waitingIsYou) status = "Paused for you. Press I'm back when you're ready.";
  else if (view.waiting) status = `Paused: waiting for ${view.waiting.nickname}`;
  else if (roomPlaying) status = "Playing together";
  else status = isHost ? "Paused. Press Start together to count everyone in." : "Paused by the host";

  return (
    <div className="dashboard-card party-room overflow-hidden">
      <div className="relative">
        <video
          ref={videoRef}
          controls={Boolean(creds)}
          playsInline
          preload="metadata"
          poster={poster}
          className="aspect-video w-full bg-black"
        >
          <source src={src} type={type} />
          Your browser can&apos;t play this video.
        </video>

        {countdown !== null ? (
          <div aria-live="assertive" className="party-countdown">
            <span key={countdown}>{countdown}</span>
          </div>
        ) : null}

        {creds && needsTap ? (
          <button
            type="button"
            className="party-overlay"
            onClick={() => {
              void videoRef.current?.play().then(() => setNeedsTap(false)).catch(() => {});
            }}
          >
            <Play className="h-8 w-8" aria-hidden="true" />
            Tap to join the movie
          </button>
        ) : null}

        {!creds && ready ? (
          <div className="party-overlay">
            {ended ? (
              <div className="party-panel text-center">
                <p className="text-[15px] font-semibold text-[color:var(--term-bright)]">{ended}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Link href="/movies" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                    Back to movies
                  </Link>
                  <Link href={`/party/start/${videoId}`} className={buttonVariants({ variant: "accent", size: "sm" })}>
                    Start a new party
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={enter} className="party-panel">
                <p className="term-label">
                  <ThemeText hacker="// watch_party" bunny="🍿 Watch party" />
                </p>
                <h2 className="mt-1 text-[17px] font-semibold leading-snug text-[color:var(--term-bright)]">
                  {mode === "create" ? `Watch ${title} together` : `You're invited to watch ${title}`}
                </h2>
                <label htmlFor="party-nickname" className="mt-4 block text-[12px] text-[color:var(--term-muted)]">
                  Your nickname (no account needed)
                </label>
                <input
                  id="party-nickname"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  maxLength={20}
                  required
                  autoFocus
                  autoComplete="nickname"
                  className="party-input mt-1.5"
                  placeholder="e.g. Sam"
                />
                {error ? (
                  <p role="alert" className="mt-2 text-[12px] text-rose-300">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" variant="accent" className="mt-4 w-full" disabled={pending || !nickname.trim()}>
                  {pending ? "Joining…" : mode === "create" ? "Start the party" : "Join the party"}
                </Button>
              </form>
            )}
          </div>
        ) : null}
      </div>

      {creds ? (
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-[18px] font-semibold text-[color:var(--term-bright)]">{title}</h2>
              <p aria-live="polite" className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[color:var(--term-muted)]">
                {view?.waiting ? <Hourglass className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                {status}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isHost && view && !roomPlaying && countdown === null ? (
                <Button type="button" variant="accent" size="sm" disabled={busy} onClick={() => void act({ op: "countdown" })}>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Start together
                </Button>
              ) : null}
              {waitingIsYou ? (
                <Button type="button" variant="accent" size="sm" disabled={busy} onClick={() => void act({ op: "back" })}>
                  I&apos;m back
                </Button>
              ) : view && !isHost && !view.waiting && roomPlaying ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy || view.waitCooldown > 0}
                  onClick={() => void act({ op: "wait" })}
                  title="Pauses the movie for everyone until you're back"
                >
                  <Hourglass className="h-3.5 w-3.5" aria-hidden="true" />
                  Wait for me
                </Button>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={() => void copyInvite()}>
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copied ? "Copied" : "Copy invite link"}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void act({ op: "leave" })}>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Leave
              </Button>
            </div>
          </div>

          {notice ? (
            <p role="status" className="party-notice">
              {notice}
            </p>
          ) : null}

          <div>
            <p className="term-label flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <ThemeText hacker={`// watching [${view?.members.length ?? 0}]`} bunny={`Watching (${view?.members.length ?? 0})`} />
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {view?.members.map((member) => {
                const host = member.id === view.host;
                const you = member.id === view.you;
                return (
                  <li key={member.id} className="party-member" data-host={host || undefined}>
                    <span aria-hidden="true">{host ? <Crown className="h-3.5 w-3.5" /> : "🐰"}</span>
                    <span className="max-w-[10rem] truncate">{member.nickname}</span>
                    {you ? <span className="text-[color:var(--term-muted)]">(you)</span> : null}
                    {view.waiting?.id === member.id ? <Hourglass className="h-3 w-3 text-[color:var(--term-muted)]" aria-label="waiting" /> : null}
                    {isHost && !you ? (
                      <span className="party-member-actions">
                        <button type="button" disabled={busy} onClick={() => void act({ op: "pass", to: member.id })}>
                          make host
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(`Remove ${member.nickname} from the party? They won't be able to rejoin.`)) {
                              void act({ op: "remove", to: member.id });
                            }
                          }}
                        >
                          remove
                        </button>
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>

          {isHost && view ? (
            <label className="flex w-fit cursor-pointer items-center gap-2 text-[12px] text-[color:var(--term-muted)]">
              <input
                type="checkbox"
                checked={view.anyoneCanPause}
                disabled={busy}
                onChange={(event) => void act({ op: "allowPause", on: event.target.checked })}
                className="accent-[var(--accent)]"
              />
              Let everyone play and pause (only you can skip around)
            </label>
          ) : (
            <p className="text-[11px] text-[color:var(--term-muted)]">
              {view?.anyoneCanPause
                ? "Anyone can play and pause. The host controls skipping."
                : "The host controls the movie. Use Wait for me if you need a minute."}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
