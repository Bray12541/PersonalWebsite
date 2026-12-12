import type { Metadata } from "next";

import { MaintenancePage, maintenanceOn } from "@/components/public/MaintenancePage";
import { MoviesShell } from "@/components/public/MoviesShell";
import { PartyEnded } from "@/components/public/PartyEnded";
import { PartyRoom } from "@/components/public/PartyRoom";
import { mediaRemote, signedMediaUrl } from "@/lib/media";
import { getPublicVideo } from "@/lib/profile";
import { partyVideoId, validPartyCode } from "@/lib/watch-party";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch party", robots: { index: false } };

type Params = { params: Promise<{ code: string }> };

export default async function PartyPage({ params }: Params) {
  if (maintenanceOn()) return <MaintenancePage />;
  const { code } = await params;
  const videoId = validPartyCode(code) ? partyVideoId(code) : null;
  const video = videoId ? await getPublicVideo(videoId) : null;

  return (
    <MoviesShell prompt="personal@localhost:~$ ./party --join" backHref="/movies" backLabel="cd ./movies">
      {video ? (
        <PartyRoom
          mode="join"
          code={code}
          videoId={video.id}
          title={video.title}
          src={(mediaRemote() && video.fileName && signedMediaUrl(video.fileName)) || `/movies/${video.id}/stream`}
          type={video.fileName?.endsWith(".webm") ? "video/webm" : "video/mp4"}
          poster={video.posterName ? `/movies/${video.id}/poster?v=2` : undefined}
        />
      ) : (
        <PartyEnded message="This party has ended, or the link is wrong." />
      )}
    </MoviesShell>
  );
}
