/* eslint-disable @next/next/no-img-element */

import { LiveStats } from "@/components/public/LiveStats";
import { safeImage } from "@/lib/image-source";
import type { PublicProfile } from "@/lib/profile";

type ProfileHeroProps = {
  profile: PublicProfile;
  accent: string;
  loads: number[];
};

export function ProfileHero({ profile, accent, loads }: ProfileHeroProps) {
  const banner = safeImage(profile.bannerUrl, "/banner.jpg");
  const avatar = profile.avatarUrl?.trim();
  const initial = profile.displayName.trim().charAt(0).toUpperCase() || "P";

  return (
    <section className="dashboard-hero relative overflow-hidden">
      <img
        src={banner}
        alt=""
        className="dashboard-hero-banner absolute inset-0 h-full w-full object-cover object-[center_42%]"
      />
      <div aria-hidden="true" className="dashboard-hero-tint absolute inset-0" />
      <div
        aria-hidden="true"
        className="dashboard-hero-haze pointer-events-none absolute inset-0"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(1,5,3,0.94)_0%,rgba(1,5,3,0.66)_44%,rgba(1,5,3,0.34)_78%,rgba(1,5,3,0.58)_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(0deg,#020604_0%,rgba(2,6,4,0.62)_30%,rgba(2,6,4,0.12)_100%)]"
      />
      <div
        aria-hidden="true"
        className="dashboard-hero-scanlines absolute inset-0"
      />

      <div className="relative z-10 flex min-h-[440px] flex-col">
        <div className="dashboard-hero-bar flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="terminal-dots">
              <span className="terminal-dot" />
              <span className="terminal-dot" />
              <span className="terminal-dot" />
            </span>
            <span className="truncate font-mono text-[9px] tracking-[0.18em] text-[color:var(--term-muted)]">
              personal@localhost:~$ ./profile
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono text-[9px] tracking-[0.18em] text-[color:var(--term-faint)]">
            <span className="hidden sm:inline">tty1</span>
            <span className="hidden sm:inline">132×38</span>
            <span className="flex items-center gap-1.5 text-[color:var(--term-accent)]">
              <span aria-hidden="true" className="terminal-led" />
              session
            </span>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-end gap-8 p-5 pb-8 pt-10 sm:p-8 sm:pb-9 lg:p-10 lg:pb-10">
          <div className="flex flex-col gap-9 min-[1180px]:flex-row min-[1180px]:items-end min-[1180px]:justify-between min-[1180px]:gap-12">
            <div className="motion-hero flex min-w-0 flex-col gap-7 sm:flex-row sm:items-center sm:gap-8">
              <div className="relative shrink-0">
                <div className="dashboard-avatar-ring relative h-28 w-28 overflow-hidden rounded-full p-[3px] sm:h-32 sm:w-32 lg:h-36 lg:w-36">
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={`${profile.displayName}'s avatar`}
                      className="h-full w-full rounded-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center rounded-full font-mono text-5xl font-bold text-[#021008]"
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
                  className="absolute bottom-2 right-2 h-3 w-3 rounded-full border-[3px] border-[#020604] bg-[var(--accent)] shadow-[0_0_12px_var(--accent)] sm:h-3.5 sm:w-3.5"
                />
              </div>

              <div className="min-w-0">
                <p className="term-prompt flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-[var(--accent)]">
                    ~
                  </span>
                  $ whoami
                </p>
                <h1 className="terminal-title mt-2.5 flex items-baseline gap-1 text-[34px] font-bold leading-[1.02] sm:text-[46px] lg:text-[56px]">
                  <span className="min-w-0 break-words">{profile.displayName}</span>
                  <span aria-hidden="true" className="terminal-caret" />
                </h1>
              </div>
            </div>

            <LiveStats fallbackLoads={loads} />
          </div>
        </div>
      </div>
    </section>
  );
}
