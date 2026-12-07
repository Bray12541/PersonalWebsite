/* eslint-disable @next/next/no-img-element */

import { ArrowUpRight, Music2 } from "lucide-react";
import type { ReactNode } from "react";
import { SoftText, ThemeText } from "@/components/public/ThemeText";

/**
 * Pure markup for the listening panel. It has no hooks so the server
 * component (saved track) and the live Spotify client component share it.
 */

export type ListeningTrack = {
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  url: string | null;
};

type NowPlayingViewProps = {
  track: ListeningTrack | null;
  /** The `// …` line under the heading. */
  label: string;
  /** Equalizer bars move only while something is actually playing. */
  active: boolean;
  /** Text for the link button, e.g. "play" or "open_in_spotify". */
  linkLabel?: string;
  /** Shown when there is no link. */
  footnote?: string;
  /** Rendered at the bottom of the card, e.g. the progress bar. */
  children?: ReactNode;
};

function Equalizer({ active }: { active: boolean }) {
  const heights = [6, 11, 8, 14, 9, 16, 7, 12, 9, 15, 10];

  return (
    <span
      aria-hidden="true"
      className="flex h-5 items-end gap-[2px]"
      data-eq={active ? "on" : "off"}
    >
      {heights.map((height, index) => (
        <span
          key={`${height}-${index}`}
          className="eq-bar w-[2px] rounded-sm bg-[var(--accent)]/65 shadow-[0_0_6px_var(--accent)]"
          style={{
            height: `${height}px`,
            animationDelay: `${-0.15 * index}s`,
          }}
        />
      ))}
    </span>
  );
}

export function safeHttpUrl(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed && /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

export function NowPlayingView({
  track,
  label,
  active,
  linkLabel = "play",
  footnote = "[ saved_to_listening_corner ]",
  children,
}: NowPlayingViewProps) {
  const artwork = track?.artworkUrl?.trim() || null;
  const link = safeHttpUrl(track?.url);

  return (
    <section
      id="listening"
      className="dashboard-card motion-lift scroll-reveal flex min-h-[280px] flex-col overflow-hidden p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <Music2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="now_playing" bunny="🎧 Listening to" />
            </h2>
            <p className="term-label mt-1"><SoftText text={`// ${label}`} /></p>
          </div>
        </div>
        <Equalizer active={active} />
      </div>

      <div className="mt-5 flex flex-1 gap-4">
        <div className="term-media relative h-[118px] w-[118px] shrink-0 overflow-hidden">
          {artwork ? (
            <img
              key={artwork}
              src={artwork}
              alt={track ? `Artwork for ${track.title}` : "Album artwork"}
              className="motion-art h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_35%_25%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_65%),#010402]">
              <Music2
                className="h-7 w-7 text-[var(--accent)]/25"
                strokeWidth={1.4}
                aria-hidden="true"
              />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#010402]/55 to-transparent" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center">
          {track ? (
            <>
              <h3 className="line-clamp-2 text-[20px] font-semibold leading-[1.2] text-[color:var(--term-bright)]">
                {track.title}
              </h3>
              <p className="mt-1.5 truncate text-[11px] text-[color:var(--term-muted)]">
                <span aria-hidden="true" className="term-accent t-hacker">
                  {"//"}
                </span>{" "}
                {track.artist || "unknown_artist"}
              </p>

              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="term-button mt-4 w-fit"
                >
                  <span aria-hidden="true" className="t-hacker">&gt;</span>
                  <SoftText text={linkLabel} />
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : (
                <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
                  {footnote}
                </p>
              )}
            </>
          ) : (
            <>
              <h3 className="text-[16px] font-semibold text-[color:var(--term-text)]">
                {label === "last_played" ? "nothing_played_yet" : "nothing_on_repeat"}
                <span aria-hidden="true" className="terminal-caret ml-1.5" />
              </h3>
              <p className="mt-2 text-[11px] leading-relaxed text-[color:var(--term-muted)]">
                {label === "last_played"
                  ? "The next song on Spotify shows up here."
                  : "Check back after the next good recommendation."}
              </p>
            </>
          )}
        </div>
      </div>

      {children}
    </section>
  );
}
