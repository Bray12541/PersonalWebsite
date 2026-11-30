/* eslint-disable @next/next/no-img-element */

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";

import type { ProfileEditorValues } from "@/components/admin/profile-values";
import { backgroundMeta, isBackgroundId, safeAccent } from "@/lib/theme";

export function ProfilePreview({ values }: { values: ProfileEditorValues }) {
  const accent = safeAccent(values.accentColor);
  const background = isBackgroundId(values.backgroundStyle)
    ? values.backgroundStyle
    : "aurora";
  const initial =
    values.displayName.trim().charAt(0).toUpperCase() || "P";
  const validBanner = /^(https?:\/\/|\/)/i.test(values.bannerUrl.trim());
  const validAvatar = /^(https?:\/\/|\/)/i.test(values.avatarUrl.trim());

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#08090e]">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
        <span className="label-mono">Live preview</span>
        <Link
          href="/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[10px] text-white/35 transition hover:text-white/70"
        >
          Open
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div className="p-4">
        <div
          className="overflow-hidden rounded-xl border border-white/10 bg-[#050508]"
          style={{ "--accent": accent } as CSSProperties}
        >
          <div className="relative h-20">
            {validBanner ? (
              <img
                src={values.bannerUrl.trim()}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="aurora-field h-full w-full" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#050508] via-transparent to-transparent" />

            <div className="absolute bottom-0 left-3 translate-y-1/2">
              {validAvatar ? (
                <img
                  src={values.avatarUrl.trim()}
                  alt=""
                  className="h-11 w-11 rounded-xl border border-white/20 object-cover shadow-lg"
                />
              ) : (
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 font-display text-base font-semibold text-white shadow-lg"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 30%, #050508))`,
                  }}
                >
                  {initial}
                </div>
              )}
            </div>
          </div>

          <div className="px-3 pb-3 pt-8">
            <p className="truncate text-[13px] font-semibold text-white">
              {values.displayName.trim() || "Your name"}
            </p>
            <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-white/40">
              {values.headline.trim() || "Your headline appears here."}
            </p>

            {values.status.trim() ? (
              <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[8px] text-white/50">
                <span
                  aria-hidden="true"
                  className="h-1 w-1 rounded-full"
                  style={{ backgroundColor: accent }}
                />
                {values.status}
              </span>
            ) : null}

            <div className="mt-3 space-y-1.5">
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 rounded-md border border-white/[0.06] bg-white/[0.02] px-2 py-1.5"
                >
                  <span className="h-3.5 w-3.5 rounded bg-white/[0.08]" />
                  <span className="h-1 w-16 rounded bg-white/[0.08]" />
                  <span className="ml-auto h-1 w-1 rounded-full bg-white/[0.12]" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-white/[0.06] px-3 py-2.5 text-[9px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/30">Accent</span>
              <span className="flex items-center gap-1.5 font-mono text-white/55">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: accent }}
                />
                {accent}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/30">Background</span>
              <span className="text-white/55">
                {backgroundMeta(background).label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/30">Glow</span>
              <span className="text-white/55">{values.glow ? "On" : "Off"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
