import type { Metadata } from "next";
import { Download, Popcorn } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { LikeButton } from "@/components/public/LikeButton";
import { MaintenancePage, maintenanceOn } from "@/components/public/MaintenancePage";
import { MoviesShell } from "@/components/public/MoviesShell";
import { VideoPlayer } from "@/components/public/VideoPlayer";
import { getPublicVideo } from "@/lib/profile";
import { mediaRemote, signedMediaUrl } from "@/lib/media";
import { formatDuration, recordVideoView } from "@/lib/videos";
import { partiesEnabled } from "@/lib/watch-party";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const video = await getPublicVideo(id);
  return { title: video ? video.title : "Movies & more" };
}

export default async function WatchPage({ params }: Params) {
  if (maintenanceOn()) return <MaintenancePage />;

  const { id } = await params;
  const video = await getPublicVideo(id);
  if (!video) notFound();

  await recordVideoView(video.id);
  const duration = formatDuration(video.durationSec);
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
              {partiesEnabled() ? (
                <Link
                  href={`/party/start/${video.id}`}
                  prefetch={false}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--accent)]/40 bg-[color:var(--accent)]/10 px-3 text-[11px] text-[color:var(--term-bright)] transition hover:bg-[color:var(--accent)]/20"
                >
                  <Popcorn className="h-3.5 w-3.5" aria-hidden="true" />
                  Watch together
                </Link>
              ) : null}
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
