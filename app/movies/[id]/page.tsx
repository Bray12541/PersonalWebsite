/* eslint-disable @next/next/no-img-element */

import type { Metadata } from "next";
import { Download, Play, Popcorn } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { LikeButton } from "@/components/public/LikeButton";
import { MaintenancePage, maintenanceOn } from "@/components/public/MaintenancePage";
import { MoviesShell } from "@/components/public/MoviesShell";
import { ThemeText } from "@/components/public/ThemeText";
import { VideoPlayer } from "@/components/public/VideoPlayer";
import { getPublicVideo } from "@/lib/profile";
import { mediaRemote, signedMediaUrl } from "@/lib/media";
import { formatDuration, recordVideoView } from "@/lib/videos";
import { partiesEnabled } from "@/lib/watch-party";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
type PageProps = Params & { searchParams: Promise<{ watch?: string | string[] }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const video = await getPublicVideo(id);
  return { title: video ? video.title : "Movies & more" };
}

export default async function WatchPage({ params, searchParams }: PageProps) {
  if (maintenanceOn()) return <MaintenancePage />;

  const { id } = await params;
  const { watch } = await searchParams;
  const video = await getPublicVideo(id);
  if (!video) notFound();

  const duration = formatDuration(video.durationSec);
  // Ask how they want to watch before the movie opens (while parties are on).
  if (watch !== "solo" && partiesEnabled()) {
    return (
      <MoviesShell prompt={`personal@localhost:~$ ./play "${video.title}" --how`} backHref="/movies" backLabel="cd ./movies">
        <div className="dashboard-card watch-choice mx-auto max-w-3xl overflow-hidden">
          {video.posterName ? (
            <img src={`/movies/${video.id}/poster?v=2`} alt="" className="watch-choice-poster" />
          ) : null}
          <div className="relative p-6 text-center sm:p-10">
            <p className="term-label">
              <ThemeText hacker="// how do you want to watch?" bunny="How do you want to watch?" />
            </p>
            <h2 className="mt-2 text-[22px] font-semibold leading-tight text-[color:var(--term-bright)] sm:text-[26px]">
              {video.title}
            </h2>
            {duration ? <p className="mt-1 text-[12px] text-[color:var(--term-muted)]">{duration}</p> : null}
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <Link href={`/movies/${video.id}?watch=solo`} prefetch={false} className="watch-choice-option">
                <Play className="h-6 w-6" aria-hidden="true" />
                <span className="text-[15px] font-semibold">Watch by myself</span>
                <span className="text-[12px] text-[color:var(--term-muted)]">Start the movie now</span>
              </Link>
              <Link href={`/party/start/${video.id}`} prefetch={false} className="watch-choice-option" data-party>
                <Popcorn className="h-6 w-6" aria-hidden="true" />
                <span className="text-[15px] font-semibold">Watch together</span>
                <span className="text-[12px] text-[color:var(--term-muted)]">Get a link and watch in sync with friends</span>
              </Link>
            </div>
          </div>
        </div>
      </MoviesShell>
    );
  }

  await recordVideoView(video.id);
  const type = video.fileName?.endsWith(".webm") ? "video/webm" : "video/mp4";

  return (
    <MoviesShell
      prompt={`personal@localhost:~$ ./play "${video.title}"`}
      backHref="/movies"
      backLabel="cd ./movies"
    >
      <div className="dashboard-card overflow-hidden">
        <VideoPlayer
          id={video.id}
          src={
            (mediaRemote() && video.fileName && signedMediaUrl(video.fileName)) ||
            `/movies/${video.id}/stream`
          }
          type={type}
          poster={video.posterName ? `/movies/${video.id}/poster?v=2` : undefined}
        />
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-[20px] font-semibold leading-tight text-[color:var(--term-bright)]">
              {video.title}
            </h2>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <LikeButton
                targetType="video"
                targetId={video.id}
                initialCount={video.likes}
                size="md"
              />
              <a href={`/movies/${video.id}/download`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-[11px] text-white/70 transition hover:bg-white/[0.06]" aria-label="Download video">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download MP4
              </a>
            </div>
          </div>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
            {[
              duration,
              `${video.views + 1} views`,
              video.createdAt.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {video.description ? (
            <p className="mt-4 whitespace-pre-line text-[13px] leading-relaxed text-[color:var(--term-body)]">
              {video.description}
            </p>
          ) : null}
        </div>
      </div>
    </MoviesShell>
  );
}
