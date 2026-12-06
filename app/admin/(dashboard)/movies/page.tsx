import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/PageHeader";
import { RefreshWhile } from "@/components/admin/RefreshWhile";
import { SisPasswordForm } from "@/components/admin/SisPasswordForm";
import { SuggestionList } from "@/components/admin/SuggestionList";
import { VideoRow } from "@/components/admin/VideoRow";
import { VideoUploader } from "@/components/admin/VideoUploader";
import { WatchLog } from "@/components/admin/WatchLog";
import { buttonVariants } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/session";
import {
  getOwnerSuggestions,
  getOwnerVideos,
  getSisPasswordHash,
} from "@/lib/profile";
import { formatDuration } from "@/lib/videos";
import { watchLog } from "@/lib/watching";

export const metadata: Metadata = { title: "Movies" };

function formatBytes(bytes: bigint) {
  const value = Number(bytes);
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(value / 1024 ** 2))} MB`;
}

export default async function AdminMoviesPage() {
  const { owner } = await requireOwner();
  const [videos, suggestions, sisPasswordHash] = await Promise.all([
    getOwnerVideos(owner.id),
    getOwnerSuggestions(owner.id),
    getSisPasswordHash(),
  ]);
  const busy = videos.some(
    (video) =>
      video.status === "processing" || video.status === "queued" || video.status === "uploading",
  );
  const viewers = watchLog();
  const now = Date.now();
  const ready = videos.filter((video) => video.status === "ready").length;

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Movies & more"
        description={`${ready} ready · visible videos are listed newest first; “Sis Movies only” ones go in the password-locked tab instead.`}
        actions={
          <Link
            href="/movies"
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            View tab
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      <RefreshWhile active={busy} />
      <RefreshWhile active={!busy} intervalMs={10_000} />
      <WatchLog records={viewers} now={now} />
      <VideoUploader />
      <SisPasswordForm configured={Boolean(sisPasswordHash)} />
      <SuggestionList suggestions={suggestions} />

      {videos.length > 0 ? (
        <div className="mt-4 space-y-3">
          {videos.map((video) => (
            <VideoRow
              key={video.id}
              video={{
                id: video.id,
                title: video.title,
                description: video.description,
                status: video.status,
                progress: video.progress,
                error: video.error,
                visible: video.visible,
                sisOnly: video.sisOnly,
                hasPoster: Boolean(video.posterName),
                duration: formatDuration(video.durationSec),
                size: formatBytes(video.sizeBytes),
                views: video.views,
              }}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}
