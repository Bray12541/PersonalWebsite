/* eslint-disable @next/next/no-img-element */

import { Crown, Eye, Gamepad2, MapPin, Music2 } from "lucide-react";

import { CopyLinkButton } from "@/components/public/CopyLinkButton";
import { LiveStats } from "@/components/public/LiveStats";
import { safeImage } from "@/lib/image-source";
import type { PublicProfile } from "@/lib/profile";

type ProfileHeroProps = {
  profile: PublicProfile;
  accent: string;
  loads: number[];
  shareUrl: string;
};

export function ProfileHero({
  profile,
  accent,
  loads,
  shareUrl,
}: ProfileHeroProps) {
  const banner = safeImage(profile.bannerUrl, "/banner.jpg");
  const avatar = profile.avatarUrl?.trim();
  const initial = profile.displayName.trim().charAt(0).toUpperCase() || "P";
  const interests = [
    profile.gamingFavorites?.trim()
      ? { label: "Gamer", icon: Gamepad2 }
      : null,
    profile.musicFavorites?.trim()
      ? { label: "Music lover", icon: Music2 }
      : null,
    profile.location?.trim()
      ? { label: profile.location.trim(), icon: MapPin }
      : null,
    profile.showViews
      ? {
          label: `${profile.views.toLocaleString("en-US")} ${profile.views === 1 ? "view" : "views"}`,
          icon: Eye,
        }
      : null,
  ].filter((item): item is { label: string; icon: typeof Gamepad2 } =>
    Boolean(item),
  );

  return (
    <section className="dashboard-hero relative overflow-hidden border-b border-white/[0.06]">
      <img
        src={banner}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-[center_42%] saturate-[1.08] brightness-[0.98]"
      />
      <div className="dashboard-hero-haze pointer-events-none absolute inset-0" />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(5,4,9,0.8)_0%,rgba(5,4,9,0.48)_42%,rgba(5,4,9,0.08)_75%,rgba(5,4,9,0.35)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(0deg,#06050a_0%,rgba(6,5,10,0.16)_45%,rgba(6,5,10,0.18)_100%)]" />

      <div className="relative z-10 flex min-h-[420px] flex-col justify-between gap-9 p-5 pt-6 sm:p-8 sm:pt-8 lg:p-10 lg:pt-9">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-full border border-white/10 bg-black/25 px-3 py-1.5 backdrop-blur-md">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.8)]"
            />
            <span className="truncate font-mono text-[8px] uppercase tracking-[0.18em] text-white/55">
              {profile.status?.trim() || "Personal space"}
            </span>
          </span>

          <CopyLinkButton url={shareUrl} />
        </div>

        <div className="flex flex-col gap-8 min-[1360px]:flex-row min-[1360px]:items-end min-[1360px]:justify-between min-[1360px]:gap-10">
          <div className="motion-hero flex min-w-0 flex-col gap-6 sm:flex-row sm:items-end sm:gap-7">
            <div className="relative shrink-0">
              <div className="dashboard-avatar-ring relative h-28 w-28 overflow-hidden rounded-full p-[3px] sm:h-36 sm:w-36 lg:h-40 lg:w-40">
                {avatar ? (
                  <img
                    src={avatar}
                    alt={`${profile.displayName}'s avatar`}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center rounded-full font-display text-5xl font-semibold text-white"
                    style={{
                      backgroundImage: `linear-gradient(145deg, ${accent}, color-mix(in srgb, ${accent} 20%, #06050a))`,
                    }}
                  >
                    {initial}
                  </div>
                )}
              </div>
              <span
                aria-label={profile.status?.trim() || "Online"}
                title={profile.status?.trim() || "Online"}
                className="absolute bottom-2 right-2 h-3.5 w-3.5 rounded-full border-[3px] border-[#06050a] bg-emerald-300 shadow-[0_0_10px_rgba(110,231,183,0.7)] sm:h-4 sm:w-4"
              />
            </div>

            <div className="min-w-0 pb-0.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="font-display text-[38px] font-semibold leading-[1.02] tracking-[-0.045em] text-white sm:text-[46px] lg:text-[52px]">
                  {profile.displayName}
                </h1>
                <Crown
                  className="h-5 w-5 text-[var(--accent)]/90 sm:h-6 sm:w-6"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-display text-[13px] font-medium tracking-[-0.01em] text-white/50 sm:text-[14px]">
                @{profile.handle}
              </p>
              <p className="mt-3.5 max-w-[600px] text-[14px] leading-[1.7] text-white/78 sm:text-[15px]">
                {profile.headline || "A small corner of the internet."}
              </p>

              {interests.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {interests.map((item) => {
                    const Icon = item.icon;
                    return (
                      <span
                        key={item.label}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/15 px-2.5 py-1 text-[10px] text-white/50 backdrop-blur-sm"
                      >
                        <Icon
                          className="h-3 w-3 text-[var(--accent)]/85"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        {item.label}
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <LiveStats fallbackLoads={loads} />
        </div>
      </div>
    </section>
  );
}
