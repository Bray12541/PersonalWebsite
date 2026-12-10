/* eslint-disable @next/next/no-img-element */

import Link from "next/link";

import { LiveStats } from "@/components/public/LiveStats";
import { OnlineNow } from "@/components/public/OnlineNow";
import { PresenceBadge } from "@/components/public/PresenceBadge";
import { TaskList } from "@/components/public/TaskList";
import { ThemeText } from "@/components/public/ThemeText";
import { safeImage, uploadSrc } from "@/lib/image-source";
import type { PublicProfile } from "@/lib/profile";
import { parseTrackedApps } from "@/lib/tracked-apps";

type ProfileHeroProps = {
  profile: PublicProfile;
  accent: string;
  loads: number[];
  tagline: string;
  showTasklist: boolean;
  showStats: boolean;
  drift: boolean;
};

export function ProfileHero({
  profile,
  accent,
  loads,
  tagline,
  showTasklist,
  showStats,
  drift,
}: ProfileHeroProps) {
  const banner = safeImage(profile.bannerUrl, "/banner.jpg");
  const avatar = uploadSrc(profile.avatarUrl?.trim());
  const hasTasklist = showTasklist && parseTrackedApps(profile.trackedApps).apps.length > 0;
  const initial = profile.displayName.trim().charAt(0).toUpperCase() || "P";

  return (
    <section className="dashboard-hero relative z-[80] overflow-hidden">
      <img
        src={banner}
        alt=""
        className={`${drift ? "hero-drift " : ""}hero-banner absolute inset-0 h-full w-full object-cover object-[center_42%]`}
      />
      <div aria-hidden="true" className="hero-banner-tint pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="hero-fade pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(0deg,#020604_0%,transparent_100%)]"
      />
      {profile.backgroundTrackUrl ? (
        // BackgroundMusic draws the track's spectrum here while it plays.
        <canvas data-visualizer aria-hidden="true" className="hero-visualizer" />
      ) : null}

      <div className="dashboard-hero-body relative z-10 flex flex-col">
        <div className="dashboard-hero-bar flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="terminal-dots">
              <span className="terminal-dot" />
              <span className="terminal-dot" />
              <span className="terminal-dot" />
            </span>
            <span className="truncate font-mono text-[9px] tracking-[0.18em] text-[color:var(--term-muted)]">
              <ThemeText hacker="personal@localhost:~$ ./profile" bunny="🐾 the burrow" />
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono text-[9px] tracking-[0.18em] text-[color:var(--term-faint)]">
            <Link
              href="/movies"
              className="rounded-sm border border-[var(--accent)]/50 bg-[#010402]/70 px-2.5 py-1 text-[10px] text-[color:var(--term-bright)] transition hover:border-[var(--accent)] hover:shadow-[0_0_10px_var(--accent)]"
            >
              <ThemeText
                hacker={
                  <>
                    <span aria-hidden="true" className="term-accent">
                      &gt;{" "}
                    </span>
                    movies_&amp;_more
                  </>
                }
                bunny="🎬 Movies & more"
              />
            </Link>
            <span className="t-hacker hidden sm:inline">tty1</span>
            <span className="t-hacker hidden sm:inline">132×38</span>
            <OnlineNow />
            <PresenceBadge />
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-end gap-8 p-5 pb-8 pt-10 sm:p-8 sm:pb-9 lg:p-10 lg:pb-10">
          <div className="flex flex-col gap-9 min-[1180px]:flex-row min-[1180px]:items-end min-[1180px]:justify-between min-[1180px]:gap-12">
            <div className="motion-hero flex min-w-0 flex-col gap-7 sm:flex-row sm:items-center sm:gap-8">
              <div className="relative shrink-0 self-start sm:self-auto">
                <span aria-hidden="true" className="bunny-ear bunny-ear-left" />
                <span aria-hidden="true" className="bunny-ear bunny-ear-right" />
                <div className="dashboard-avatar-ring relative h-28 w-28 overflow-hidden rounded-full p-[3px] sm:h-32 sm:w-32 lg:h-36 lg:w-36">
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={`${profile.displayName}'s avatar`}
                      className="avatar-glitch h-full w-full rounded-full object-cover"
                    />
                  ) : (
                    <div
                      className="avatar-glitch flex h-full w-full items-center justify-center rounded-full font-mono text-5xl font-bold text-[#021008]"
                      style={{
                        backgroundImage: `linear-gradient(145deg, color-mix(in srgb, ${accent} 82%, white), color-mix(in srgb, ${accent} 38%, #021008))`,
                      }}
                    >
                      {initial}
                    </div>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className="avatar-ping absolute bottom-2 right-2 h-3 w-3 rounded-full border-[3px] border-[#020604] bg-[var(--accent)] shadow-[0_0_12px_var(--accent)] sm:h-3.5 sm:w-3.5"
                />
              </div>

              <div className="min-w-0">
                <p className="term-prompt flex items-center gap-1.5">
                  <ThemeText
                    hacker={
                      <>
                        <span aria-hidden="true" className="text-[var(--accent)]">
                          ~
                        </span>{" "}
                        $ whoami
                      </>
                    }
                    bunny="🐰 hi, I'm"
                  />
                </p>
                <h1 className="terminal-title mt-2.5 flex items-baseline gap-1 text-[34px] font-bold leading-[1.02] sm:text-[46px] lg:text-[56px]">
                  <span className="hero-name min-w-0 break-words">{profile.displayName}</span>
                  <span aria-hidden="true" className="terminal-caret" />
                  <span aria-hidden="true" className="bunny-ears t-bunny">🐇</span>
                </h1>
                {tagline ? (
                  <p className="hero-tagline mt-3 font-mono text-[12px] tracking-[0.06em] text-[color:var(--term-text)] sm:text-[13px]">
                    <span aria-hidden="true" className="term-accent">
                      &gt;{" "}
                    </span>
                    <span className="hero-tagline-text">{tagline}</span>
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-stretch min-[1180px]:w-auto">
              {hasTasklist ? <TaskList /> : null}
              {showStats ? <LiveStats fallbackLoads={loads} /> : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
