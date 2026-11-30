import type { CSSProperties } from "react";

import { AboutSection } from "@/components/public/AboutSection";
import { DashboardSidebar } from "@/components/public/DashboardSidebar";
import { NowPlaying } from "@/components/public/NowPlaying";
import { PhotoDialogFocus } from "@/components/public/PhotoDialogFocus";
import { PhotoGallery, PhotoViewers } from "@/components/public/PhotoGallery";
import { PlayingCard } from "@/components/public/PlayingCard";
import { ProfileHero } from "@/components/public/ProfileHero";
import { SetupCard } from "@/components/public/SetupCard";
import { ViewCounter } from "@/components/public/ViewCounter";
import { parseInterests, parseLoads } from "@/lib/profile-format";
import type { PublicProfile } from "@/lib/profile";
import { isBackgroundId, safeAccent } from "@/lib/theme";

type ProfileCardProps = {
  profile: PublicProfile;
  shareUrl: string;
};

export function ProfileCard({ profile, shareUrl }: ProfileCardProps) {
  const accent = safeAccent(profile.accentColor);
  const loads = parseLoads(profile.setupLoads);
  const interests = parseInterests(profile.interests);
  const background = isBackgroundId(profile.backgroundStyle)
    ? profile.backgroundStyle
    : "aurora";

  return (
    <div
      id="top"
      className="dashboard-shell relative isolate min-h-dvh overflow-x-clip"
      data-background={background}
      data-glow={profile.glow ? "on" : "off"}
      style={{ "--accent": accent } as CSSProperties}
    >
      <div className="dashboard-layout mx-auto flex min-h-dvh w-full max-w-[1640px] flex-col lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        <DashboardSidebar profile={profile} />

        <div className="min-w-0">
          <ProfileHero
            profile={profile}
            accent={accent}
            loads={loads}
            shareUrl={shareUrl}
          />

          <main className="dashboard-content px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
            <div className="dashboard-grid">
              <div className="dashboard-row-primary">
                <AboutSection profile={profile} interests={interests} />
                <NowPlaying
                  title={profile.nowPlayingTitle}
                  artist={profile.nowPlayingArtist}
                  artworkUrl={profile.nowPlayingArtworkUrl}
                  url={profile.nowPlayingUrl}
                />
              </div>

              <div className="dashboard-row-secondary">
                <PhotoGallery photos={profile.galleryPhotos} />
                <div className="dashboard-stack">
                  <SetupCard profile={profile} />
                  <PlayingCard profile={profile} />
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>

      <PhotoViewers photos={profile.galleryPhotos} />
      <PhotoDialogFocus />
      <ViewCounter />
    </div>
  );
}
