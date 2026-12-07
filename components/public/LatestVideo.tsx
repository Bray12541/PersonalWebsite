/* eslint-disable @next/next/no-img-element */

import { Clapperboard, Film, Play } from "lucide-react";
import Link from "next/link";

import { getPublicVideos } from "@/lib/profile";
import { formatDuration } from "@/lib/videos";
import { ThemeText } from "@/components/public/ThemeText";

/** The newest Movies & more upload. Renders nothing until there is one. */
export async function LatestVideo() {
  const videos = await getPublicVideos();
  const latest = videos[0];
  if (!latest) return null;

  const duration = formatDuration(latest.durationSec);

  return (
    <section
      id="latest-video"
      className="dashboard-card motion-lift flex flex-col overflow-hidden p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <Clapperboard className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="latest_upload" bunny="🎬 Latest upload" />
            </h2>
            <p className="term-label mt-1"><ThemeText hacker="// movies_&_more" bunny="fresh in Movies & more" /></p>
          </div>
        </div>
        <Link href="/movies" className="term-link-button">
          {videos.length > 1 ? `all ${videos.length}` : "browse"}
          <span aria-hidden="true" className="text-[var(--accent)]/60">
            →
          </span>
        </Link>
      </div>

      <Link
        href={`/movies/${latest.id}`}
        className="group mt-4 flex min-w-0 items-center gap-4"
      >
        <span className="term-media relative aspect-video w-36 shrink-0 overflow-hidden sm:w-44">
          {latest.posterName ? (
            <img
              src={`/movies/${latest.id}/poster?v=2`}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              <Film className="h-6 w-6 text-[var(--accent)]/25" aria-hidden="true" />
            </span>
          )}
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-[#010402]/30 opacity-80 transition group-hover:opacity-100"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--accent)]/60 bg-[#010402]/70 text-[var(--accent)] shadow-[0_0_14px_var(--accent)]">
              <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
            </span>
          </span>
          {duration ? (
            <span className="absolute bottom-1 right-1 rounded-sm bg-[#010402]/80 px-1 font-mono text-[9px] text-[color:var(--term-bright)]">
              {duration}
            </span>
          ) : null}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[color:var(--term-bright)] group-hover:text-[var(--accent)]">
            {latest.title}
          </span>
          <span className="mt-1.5 block font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
            {latest.views} {latest.views === 1 ? "view" : "views"} ·{" "}
            {latest.createdAt.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </span>
        </span>
      </Link>
    </section>
  );
}
