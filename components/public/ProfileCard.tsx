import type { CSSProperties } from "react";

import { AboutSection } from "@/components/public/AboutSection";
import { NowPlaying } from "@/components/public/NowPlaying";
import { PhotoDialogFocus } from "@/components/public/PhotoDialogFocus";
import { PhotoGallery, PhotoViewers } from "@/components/public/PhotoGallery";
import { PlayingCard } from "@/components/public/PlayingCard";
import { ProfileHero } from "@/components/public/ProfileHero";
import { SetupCard } from "@/components/public/SetupCard";
import { TerminalBackdrop } from "@/components/public/TerminalBackdrop";
import { ViewCounter } from "@/components/public/ViewCounter";
import { parseInterests, parseLoads } from "@/lib/profile-format";
import type { PublicProfile } from "@/lib/profile";
import { isBackgroundId, safeAccent } from "@/lib/theme";

type ProfileCardProps = {
  profile: PublicProfile;
};

export function ProfileCard({ profile }: ProfileCardProps) {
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
      <TerminalBackdrop />

      <div className="dashboard-layout mx-auto min-h-dvh w-full max-w-[1640px]">
        <ProfileHero profile={profile} accent={accent} loads={loads} />

        <main className="dashboard-content px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
          <div className="dashboard-grid">
            <div className="dashboard-row-primary">
              <AboutSection profile={profile} interests={interests} />
              <NowPlaying
                title={profile.nowPlayingTitle}
                artist={profile.nowPlayingArtist}
                artworkUrl={profile.nowPlayingArtworkUrl}
                url={profile.nowPlayingUrl}
                fallback={profile.musicFavorites}
                spotifyConnected={Boolean(profile.spotifyConnectedAt)}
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

      <PhotoViewers photos={profile.galleryPhotos} />
      <PhotoDialogFocus />
      <ViewCounter />
    </div>
  );
}
