import type { CSSProperties } from "react";

import { AboutSection } from "@/components/public/AboutSection";
import { CustomPanels } from "@/components/public/CustomPanels";
import { BackgroundMusic } from "@/components/public/BackgroundMusic";
import { BootScreen } from "@/components/public/BootScreen";
import { NowPlaying } from "@/components/public/NowPlaying";
import { Guestbook } from "@/components/public/Guestbook";
import { LatestVideo } from "@/components/public/LatestVideo";
import { LiveTicker } from "@/components/public/LiveTicker";
import { PhotoGallery, PhotoViewers } from "@/components/public/PhotoGallery";
import { PlayingCard } from "@/components/public/PlayingCard";
import { ProfileHero } from "@/components/public/ProfileHero";
import { RecentGames } from "@/components/public/RecentGames";
import { SetupCard } from "@/components/public/SetupCard";
import { WeatherCard } from "@/components/public/WeatherCard";
import { StatusLog } from "@/components/public/StatusLog";
import { TerminalBackdrop } from "@/components/public/TerminalBackdrop";
import { TerminalFx } from "@/components/public/TerminalFx";
import { ThemeText } from "@/components/public/ThemeText";
import { ViewCounter } from "@/components/public/ViewCounter";
import { BOOT_SCRIPT } from "@/lib/boot";
import { parseInterests, parseLoads } from "@/lib/profile-format";
import type { PublicProfile } from "@/lib/profile";
import { parseDesign, type SectionId } from "@/lib/site-design";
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
  const design = parseDesign(profile.design);
  const hidden = new Set<SectionId>(design.hidden);
  const show = (id: SectionId) => !hidden.has(id);
  const fxOff = new Set(design.effectsOff);
  const fx = (id: (typeof design.effectsOff)[number]) => (fxOff.has(id) ? "off" : "on");
  const showPhotos = show("photos") && profile.galleryPhotos.length > 0;

  return (
    <div
      id="top"
      className="dashboard-shell relative isolate min-h-dvh overflow-x-clip"
      data-theme={design.theme}
      data-background={background}
      data-glow={profile.glow ? "on" : "off"}
      data-fx-rain={fx("rain")}
      data-fx-scanlines={fx("scanlines")}
      data-fx-sweep={fx("sweep")}
      data-banner-tint={design.bannerTint}
      style={{ "--accent": accent } as CSSProperties}
    >
      {/* Decides before paint whether this visit shows the boot screen. */}
      {fx("boot") === "on" ? (
        <>
          <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
          <BootScreen
            name={profile.displayName}
            hasMusic={Boolean(profile.backgroundTrackUrl)}
            bunny={design.theme === "bunny"}
          />
        </>
      ) : null}
      <TerminalBackdrop />

      {design.announcement ? (
        <div className="site-announcement relative z-[85] px-4 py-2 text-center font-mono text-[11px] tracking-[0.08em] sm:px-6">
          <span aria-hidden="true" className="term-accent">
            <ThemeText hacker="! " bunny="🐰 " />
          </span>
          {design.announcementUrl ? (
            <a href={design.announcementUrl} className="underline-offset-4 hover:underline">
              {design.announcement}
            </a>
          ) : (
            design.announcement
          )}
        </div>
      ) : null}

      <div className="dashboard-layout mx-auto min-h-dvh w-full max-w-[1640px]">
        <ProfileHero
          profile={profile}
          accent={accent}
          loads={loads}
          tagline={design.tagline}
          showTasklist={show("tasklist")}
          showStats={show("stats")}
          drift={fx("bannerDrift") === "on"}
        />
        {show("ticker") ? <LiveTicker profile={profile} /> : null}

        <main className="dashboard-content px-4 pb-10 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
          <div className="dashboard-grid">
            <div className="dashboard-row-primary">
              {show("about") ? <AboutSection profile={profile} interests={interests} /> : null}
              {show("music") ? <NowPlaying
                title={profile.nowPlayingTitle}
                artist={profile.nowPlayingArtist}
                artworkUrl={profile.nowPlayingArtworkUrl}
                url={profile.nowPlayingUrl}
                fallback={profile.musicFavorites}
                spotifyConnected={Boolean(profile.spotifyConnectedAt)}
              /> : null}
            </div>

            <div className="dashboard-row-secondary">
              {show("guestbook") || show("weather") ? (
                <div className="dashboard-left">
                  {show("guestbook") ? <Guestbook /> : null}
                  {show("weather") ? <WeatherCard /> : null}
                </div>
              ) : null}
              {show("setup") || show("playing") || show("recent") || show("latestVideo") ? (
                <div className="dashboard-stack">
                  {show("setup") ? <SetupCard profile={profile} /> : null}
                  {show("playing") ? <PlayingCard profile={profile} /> : null}
                  {show("recent") ? <RecentGames /> : null}
                  {show("latestVideo") ? <LatestVideo /> : null}
                </div>
              ) : null}
            </div>
          </div>
        </main>
      </div>

      {/* Below the one-screen dashboard: the photo wall and the status log
          (each only once it has something to show). */}
      <section
        aria-label="Photos and log"
        className="dashboard-extra mx-auto w-full max-w-[1640px] px-4 pb-10 sm:px-6 lg:px-8 lg:pb-12"
      >
        {design.panels.length > 0 ? <CustomPanels panels={design.panels} /> : null}
        <div className="dashboard-row-tertiary">
          {showPhotos ? <PhotoGallery photos={profile.galleryPhotos} /> : null}
          {show("log") ? <StatusLog /> : null}
        </div>
      </section>
      {showPhotos ? <PhotoViewers photos={profile.galleryPhotos} /> : null}

      <ViewCounter />
      <TerminalFx name={profile.displayName} />
      {profile.backgroundTrackUrl ? (
        <BackgroundMusic
          src={profile.backgroundTrackUrl}
          title={profile.backgroundTrackTitle}
        />
      ) : null}
    </div>
  );
}
