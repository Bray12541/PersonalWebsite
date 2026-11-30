/* eslint-disable @next/next/no-img-element */

import { ArrowUpRight, Music2 } from "lucide-react";

type NowPlayingProps = {
  title: string | null;
  artist: string | null;
  artworkUrl: string | null;
  url: string | null;
};

function Equalizer() {
  const heights = [6, 11, 8, 14, 9, 16, 7, 12, 9, 15, 10];

  return (
    <span aria-hidden="true" className="flex h-5 items-end gap-[2px]">
      {heights.map((height, index) => (
        <span
          key={`${height}-${index}`}
          className="eq-bar w-[2px] rounded-sm bg-[var(--accent)]/55"
          style={{
            height: `${height}px`,
            animationDelay: `${-0.15 * index}s`,
          }}
        />
      ))}
    </span>
  );
}

export function NowPlaying({
  title,
  artist,
  artworkUrl,
  url,
}: NowPlayingProps) {
  const track = title?.trim();
  const byline = artist?.trim();
  const validArtwork = Boolean(artworkUrl?.trim());
  const validUrl = url && /^https?:\/\//i.test(url) ? url.trim() : null;

  return (
    <section
      id="listening"
      className="dashboard-card motion-lift scroll-reveal flex min-h-[280px] flex-col overflow-hidden p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="dashboard-card-icon">
            <Music2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">
              Currently Listening
            </h2>
            <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-white/25">
              On repeat
            </p>
          </div>
        </div>
        <Equalizer />
      </div>

      <div className="mt-5 flex flex-1 gap-5">
        <div className="group relative h-[118px] w-[118px] shrink-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0a15]">
          {validArtwork ? (
            <img
              src={artworkUrl ?? ""}
              alt={track ? `Artwork for ${track}` : "Album artwork"}
              className="motion-art h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_35%_25%,color-mix(in_srgb,var(--accent)_18%,transparent),transparent_65%),#0b0812]">
              <Music2
                className="h-7 w-7 text-white/20"
                strokeWidth={1.4}
                aria-hidden="true"
              />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center">
          {track ? (
            <>
              <h3 className="line-clamp-2 font-display text-[22px] font-semibold leading-[1.15] tracking-[-0.03em] text-white">
                {track}
              </h3>
              <p className="mt-1.5 truncate text-[12px] text-white/45">
                {byline || "Unknown artist"}
              </p>

              {validUrl ? (
                <a
                  href={validUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.035] px-3 py-1.5 text-[10px] font-medium text-white/65 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
                >
                  Listen
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : (
                <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.14em] text-white/25">
                  Saved to the listening corner
                </p>
              )}
            </>
          ) : (
            <>
              <h3 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-white/70">
                Nothing on repeat.
              </h3>
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/30">
                Check back after the next good recommendation.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
