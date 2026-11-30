/* eslint-disable @next/next/no-img-element */

import type { CSSProperties, ReactNode } from "react";
import { ArrowUpRight, Eye, MapPin } from "lucide-react";

import { CopyLinkButton } from "@/components/public/CopyLinkButton";
import { ProfileBackground } from "@/components/public/ProfileBackground";
import { SocialIcon } from "@/components/public/SocialIcon";
import { ViewCounter } from "@/components/public/ViewCounter";
import type { PublicProfile } from "@/lib/profile";
import { displayHost, platformMeta } from "@/lib/platforms";
import { safeAccent } from "@/lib/theme";

type ProfileCardProps = {
  profile: PublicProfile;
  shareUrl: string;
  telemetry: ReactNode;
};

export function ProfileCard({
  profile,
  shareUrl,
  telemetry,
}: ProfileCardProps) {
  const accent = safeAccent(profile.accentColor);
  const links = profile.links;
  const initial = profile.displayName.trim().charAt(0).toUpperCase() || "P";

  return (
    <div
      className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#050508]"
      style={{ "--accent": accent } as CSSProperties}
    >
      <ProfileBackground
        background={profile.backgroundStyle}
        accent={accent}
        glow={profile.glow}
      />

      <header className="relative h-[32vh] max-h-[400px] min-h-[220px] w-full overflow-hidden sm:h-[36vh] sm:min-h-[260px]">
        {profile.bannerUrl ? (
          <img
            src={profile.bannerUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="aurora-field aurora-drift h-full w-full" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#050508]/25 via-transparent to-[#050508]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050508] via-[#050508]/1 to-transparent" />

        <div className="absolute inset-x-0 top-0 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
          <span className="font-mono text-[10px] uppercase tracking-[0.38em] text-white/55">
            Personal
          </span>
          <CopyLinkButton url={shareUrl} />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-5 pb-14 sm:px-8 sm:pb-16 lg:px-10">
        <div className="-mt-14 sm:-mt-16 lg:-mt-[76px]">
          <div className="relative h-24 w-24 sm:h-28 sm:w-28 lg:h-32 lg:w-32">
            <div
              aria-hidden="true"
              className="absolute -inset-3 rounded-[36px] blur-2xl"
              style={{
                backgroundColor: accent,
                opacity: profile.glow ? 0.28 : 0.12,
              }}
            />
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={`${profile.displayName}'s avatar`}
                className="relative h-full w-full rounded-[26px] border border-white/15 object-cover shadow-[0_24px_64px_-24px_rgba(0,0,0,0.9)] sm:rounded-[30px]"
              />
            ) : (
              <div
                className="relative flex h-full w-full items-center justify-center rounded-[26px] border border-white/15 font-display text-4xl font-semibold text-white sm:rounded-[30px]"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 35%, #050508))`,
                }}
              >
                {initial}
              </div>
            )}
          </div>
        </div>

        <div className="mt-7 grid gap-10 lg:mt-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16">
          <section>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="max-w-full break-words font-display text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] text-white sm:text-5xl lg:text-[56px]">
                {profile.displayName}
              </h1>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.22em] text-white/50">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#c8f751] opacity-60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#c8f751]" />
                </span>
                Online
              </span>
            </div>

            {profile.headline ? (
              <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/55 sm:text-base">
                {profile.headline}
              </p>
            ) : null}

            {profile.status ? (
              <p className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] text-white/60">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: accent }}
                />
                {profile.status}
              </p>
            ) : null}

            {profile.bio ? (
              <p className="mt-6 max-w-xl whitespace-pre-line text-[14px] leading-[1.75] text-white/50">
                {profile.bio}
              </p>
            ) : null}

            {profile.location ? (
              <p className="mt-6 flex items-center gap-2 text-[11px] text-white/40">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {profile.location}
              </p>
            ) : null}
          </section>

          <section aria-label="Links" className="lg:pt-1">
            {links.length > 0 ? (
              <ul className="space-y-2.5">
                {links.map((link) => {
                  const meta = platformMeta(link.platform);
                  const label = link.label?.trim() || meta.label;
                  const detail =
                    link.platform === "email"
                      ? link.url.replace(/^mailto:/i, "")
                      : displayHost(link.url);

                  return (
                    <li key={link.id}>
                      <a
                        href={`/go/${link.id}`}
                        className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3.5 backdrop-blur-sm transition duration-200 hover:border-white/15 hover:bg-white/[0.055]"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.05] text-white/65 transition group-hover:text-white">
                          <SocialIcon platform={link.platform} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-white/85">
                            {label}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-white/45">
                            {detail}
                          </span>
                        </span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 shrink-0 text-white/25 transition duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white/70"
                          aria-hidden="true"
                        />
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex h-full min-h-32 items-center justify-center rounded-2xl border border-dashed border-white/10 px-6 text-center text-[12px] text-white/30">
                Links will appear here once they are published.
              </div>
            )}
          </section>
        </div>

        {telemetry}
      </main>

      <footer className="relative z-10 border-t border-white/[0.06]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8 lg:px-10">
          <span className="font-mono text-[9px] uppercase tracking-[0.42em] text-white/45">
            Personal
          </span>
          {profile.showViews ? (
            <span
              className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-white/45"
              aria-label={`${profile.views} profile views`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              {profile.views.toLocaleString("en-US")}
            </span>
          ) : null}
        </div>
      </footer>

      <ViewCounter />
    </div>
  );
}
