/* eslint-disable @next/next/no-img-element */

import {
  Crown,
  Gamepad2,
  Heart,
  Home,
  Images,
  Music2,
  UserRound,
} from "lucide-react";

import { SocialIcon } from "@/components/public/SocialIcon";
import { safeImage } from "@/lib/image-source";
import type { PublicProfile } from "@/lib/profile";

const NAV_ITEMS = [
  { href: "#top", label: "Home", icon: Home },
  { href: "#listening", label: "Music", icon: Music2 },
  { href: "#gaming", label: "Gaming", icon: Gamepad2 },
  { href: "#photos", label: "Gallery", icon: Images },
  { href: "#about", label: "About Me", icon: UserRound },
] as const;

export function DashboardSidebar({ profile }: { profile: PublicProfile }) {
  const banner = safeImage(profile.bannerUrl, "/banner.jpg");

  return (
    <aside className="dashboard-sidebar relative z-20 flex shrink-0 flex-col border-b border-white/[0.07] px-4 py-5 lg:sticky lg:top-0 lg:h-dvh lg:w-[248px] lg:border-b-0 lg:border-r lg:px-5 lg:py-7">
      <div className="flex flex-col items-center">
        <Crown
          className="h-[18px] w-[18px] text-[var(--accent)]/80"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <a
          href="#top"
          className="dashboard-brand-script mt-1 text-[46px] leading-none"
        >
          Personal
        </a>
        <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.24em] text-white/25">
          A private corner
        </p>
      </div>

      <div className="relative mt-5 lg:mt-10">
        <nav
          aria-label="Sections"
          className="flex gap-0.5 overflow-x-auto pb-1 [scrollbar-width:none] max-[359px]:pr-7 sm:gap-1 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;

            return (
              <a
                key={item.href}
                href={item.href}
                className="group flex h-10 shrink-0 items-center gap-1 rounded-lg px-0.5 text-[11px] font-medium text-white/50 transition hover:bg-white/[0.04] hover:text-white/85 sm:gap-3 sm:px-3 sm:text-[12px] lg:h-10 lg:px-3.5"
              >
                <Icon
                  className="h-3.5 w-3.5 shrink-0 text-white/30 transition group-hover:text-white/60 sm:h-4 sm:w-4"
                  strokeWidth={1.7}
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">{item.label}</span>
              </a>
            );
          })}
        </nav>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-7 bg-gradient-to-l from-[#0d0b12] to-transparent max-[359px]:block"
        />
      </div>

      {profile.links.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1">
          {profile.links.slice(0, 6).map((link) => (
            <a
              key={link.id}
              href={`/go/${link.id}`}
              target="_blank"
              rel="noreferrer"
              aria-label={link.label ?? "Social link"}
              title={link.label ?? "Social link"}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/35 transition hover:bg-white/[0.06] hover:text-white"
            >
              <SocialIcon platform={link.platform} className="h-3 w-3" />
            </a>
          ))}
        </div>
      ) : null}

      <div className="relative mt-auto hidden overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0810] lg:block">
        <img
          src={banner}
          alt=""
          className="h-[152px] w-full object-cover object-[center_45%] opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08060d] via-[#08060d]/45 to-transparent" />
        <p className="absolute inset-x-0 bottom-0 px-4 pb-4 font-script text-[20px] leading-tight text-white/85">
          Thanks for visiting{" "}
          <Heart
            className="inline h-3.5 w-3.5 -translate-y-0.5 fill-[#f9a8d4] text-[#f9a8d4]"
            aria-hidden="true"
          />
        </p>
      </div>
    </aside>
  );
}
