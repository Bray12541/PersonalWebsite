import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MaintenancePage, maintenanceOn } from "@/components/public/MaintenancePage";
import { MoviesShell } from "@/components/public/MoviesShell";
import { PartyEnded } from "@/components/public/PartyEnded";
import { PartyRoom } from "@/components/public/PartyRoom";
import { mediaRemote, signedMediaUrl } from "@/lib/media";
import { getPublicVideo } from "@/lib/profile";
import { partiesEnabled } from "@/lib/watch-party";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Start a watch party", robots: { index: false } };

type Params = { params: Promise<{ videoId: string }> };

export default async function StartPartyPage({ params }: Params) {
  if (maintenanceOn()) return <MaintenancePage />;
  const { videoId } = await params;
  const video = await getPublicVideo(videoId);
  if (!video) notFound();

  return (
    <MoviesShell prompt={`personal@localhost:~$ ./party --start "${video.title}"`} backHref={`/movies/${video.id}`} backLabel="cd ../">
      {partiesEnabled() ? (
        <PartyRoom
          mode="create"
          videoId={video.id}
          title={video.title}
          src={(mediaRemote() && video.fileName && signedMediaUrl(video.fileName)) || `/movies/${video.id}/stream`}
          type={video.fileName?.endsWith(".webm") ? "video/webm" : "video/mp4"}
          poster={video.posterName ? `/movies/${video.id}/poster?v=2` : undefined}
        />
      ) : (
        <PartyEnded message="Watch parties are turned off right now." />
      )}
    </MoviesShell>
  );
}
