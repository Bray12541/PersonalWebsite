"use client";

/* eslint-disable @next/next/no-img-element */

import { ListTree } from "lucide-react";
import { useEffect, useState } from "react";

import type { AppActivity, OpenApp } from "@/lib/app-activity";
import { cn } from "@/lib/utils";
import { SoftText, ThemeText } from "@/components/public/ThemeText";

type LiveAppActivity = AppActivity & { serverNow: number };

const POLL_INTERVAL_MS = 5_000;
const MAX_ROWS = 5;

function formatOpenFor(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function AppIcon({ app }: { app: OpenApp }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        aria-hidden="true"
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border border-[color:var(--term-line)] font-mono text-[8px] text-[color:var(--term-bright)]"
      >
        {app.label.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={`/api/apps/icon/${encodeURIComponent(app.process)}`}
      alt=""
      width={16}
      height={16}
      className="h-4 w-4 shrink-0 object-contain"
      onError={() => setFailed(true)}
    />
  );
}

/** Live list of the owner's approved apps that are open on the host PC. */
export function TaskList() {
  const [state, setState] = useState<LiveAppActivity | null>(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    async function poll() {
      if (document.visibilityState === "hidden" || inFlight) return;
      inFlight = true;
      try {
        const response = await fetch("/api/apps", { cache: "no-store" });
        if (!response.ok) throw new Error(`Apps ${response.status}`);
        const next = (await response.json()) as LiveAppActivity;
        if (cancelled) return;
        // Keep durations on the server's clock.
        setNow(next.serverNow);
        setState(next);
        setOffline(false);
      } catch {
        if (!cancelled) setOffline(true);
      } finally {
        inFlight = false;
      }
    }

    const interval = window.setInterval(poll, POLL_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    void poll();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const apps = state?.status === "live" ? state.apps : [];
  const shown = apps.slice(0, MAX_ROWS);
  const hidden = apps.length - shown.length;
  const unavailable = offline || state?.status === "unavailable";
  const live = state?.status === "live" && !offline;

  return (
    <div className="live-panel tasklist-panel w-full rounded-[3px] p-4 sm:max-w-[440px] sm:p-5 min-[1180px]:w-[290px] min-[1180px]:max-w-none">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[color:var(--term-line)] bg-[color:var(--accent)]/[0.06] text-[color:var(--term-muted)]"
          >
            <ListTree className="h-3 w-3" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="truncate font-mono text-[9px] uppercase tracking-[0.18em] text-[color:var(--term-bright)]">
              <ThemeText
                hacker={
                  <>
                    <span aria-hidden="true" className="term-accent">
                      $
                    </span>{" "}
                    tasklist
                  </>
                }
                bunny="🪟 Open apps"
              />
            </p>
            <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
              <ThemeText hacker="// open_apps" bunny="what I have open" />
            </p>
          </div>
        </div>
        <span
          className={cn(
            "shrink-0 font-mono text-[9px] uppercase tracking-[0.14em] tabular-nums",
            live ? "text-[color:var(--accent)]" : "text-[color:var(--term-muted)]",
          )}
        >
          {state ? `${apps.length} running` : "scanning"}
        </span>
      </div>

      <ul className="mt-4 space-y-1.5" aria-live="polite">
        {shown.map((app) => (
          <li
            key={app.process}
            className="task-row flex items-center gap-2.5 font-mono text-[11px]"
          >
            <AppIcon app={app} />
            <span className="min-w-0 flex-1 truncate text-[color:var(--term-bright)]">
              {app.label}
              {app.game ? (
                <span className="ml-1.5 text-[9px] uppercase tracking-[0.12em] text-[color:var(--accent)]">
                  game
                </span>
              ) : null}
              <span className="ml-1.5 text-[9px] text-[color:var(--term-faint)]">
                {app.process}
              </span>
            </span>
            <span className="shrink-0 text-[9px] tabular-nums text-[color:var(--term-muted)]">
              {app.startedAt ? formatOpenFor(now - app.startedAt) : "running"}
            </span>
          </li>
        ))}
        {hidden > 0 ? (
          <li className="font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-faint)]">
            + {hidden} more
          </li>
        ) : null}
        {state && shown.length === 0 ? (
          <li className="font-mono text-[10px] text-[color:var(--term-muted)]">
            <SoftText text={unavailable ? "tasklist.offline" : "no_tracked_apps_open"} />
          </li>
        ) : null}
      </ul>
    </div>
  );
}
