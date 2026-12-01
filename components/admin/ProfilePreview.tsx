/* eslint-disable @next/next/no-img-element */

import { ArrowUpRight, Music2 } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";

import type { ProfileEditorValues } from "@/components/admin/profile-values";
import { parseGame, parseSetup } from "@/lib/profile-format";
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
  const validSetupImage = /^(https?:\/\/|\/)/i.test(
    values.setupImageUrl.trim(),
  );
  const setupRows = parseSetup(values.setupDetails).slice(0, 3);
  const game = parseGame(values.gamingFavorites)?.title;
  const track = values.nowPlayingTitle.trim();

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
          className="overflow-hidden rounded-[4px] border border-[color:var(--accent)]/30 bg-[#020604] font-mono"
          style={{ "--accent": accent } as CSSProperties}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[color:var(--accent)]/20 px-2.5 py-1.5 text-[7px] uppercase tracking-[0.18em] text-white/35">
            <span className="truncate">personal@localhost:~$</span>
            <span className="shrink-0 text-[var(--accent)]">tty1</span>
          </div>

          <div className="relative h-20">
            {validBanner ? (
              <img
                src={values.bannerUrl.trim()}
                alt=""
                className="h-full w-full object-cover brightness-[0.55] grayscale"
              />
            ) : (
              <div className="h-full w-full bg-[radial-gradient(70%_120%_at_20%_0%,color-mix(in_srgb,var(--accent)_22%,transparent),transparent_70%),#020604]" />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-40 mix-blend-color"
              style={{ backgroundColor: accent }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#020604] via-[#020604]/20 to-transparent" />

            <div className="absolute bottom-0 left-3 translate-y-1/2">
              {validAvatar ? (
                <img
                  src={values.avatarUrl.trim()}
                  alt=""
                  className="h-11 w-11 rounded-[3px] border-2 border-[var(--accent)] object-cover shadow-[0_0_18px_-4px_var(--accent)]"
                />
              ) : (
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-[3px] border-2 border-[var(--accent)] text-base font-bold text-[#021008] shadow-[0_0_18px_-4px_var(--accent)]"
                  style={{
                    backgroundImage: `linear-gradient(145deg, color-mix(in srgb, ${accent} 82%, white), color-mix(in srgb, ${accent} 38%, #021008))`,
                  }}
                >
                  {initial}
                </div>
              )}
            </div>
          </div>

          <div className="px-3 pb-3 pt-8">
            <p className="text-[7px] uppercase tracking-[0.2em] text-white/30">
              ~ $ whoami
            </p>
            <p
              className="mt-0.5 truncate text-[13px] font-semibold uppercase tracking-[0.02em] text-[color:var(--accent)]"
              style={{ textShadow: `0 0 14px ${accent}` }}
            >
              {values.displayName.trim() || "Your name"}
              <span
                aria-hidden="true"
                className="ml-1 inline-block h-3 w-1 translate-y-[1px] bg-[var(--accent)]"
              />
            </p>

            {track ? (
              <div className="mt-2 flex items-center gap-2 rounded-[2px] border border-[color:var(--accent)]/15 bg-[var(--accent)]/[0.04] px-2 py-1.5">
                <Music2
                  className="h-3 w-3 shrink-0 text-[var(--accent)]/60"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[8px] text-white/60">
                    {values.nowPlayingTitle}
                  </span>
                  {values.nowPlayingArtist.trim() ? (
                    <span className="block truncate text-[7px] text-white/30">
                      {values.nowPlayingArtist}
                    </span>
                  ) : null}
                </span>
              </div>
            ) : null}

            {setupRows.length > 0 ? (
              <div className="mt-2 flex items-center gap-2 rounded-[2px] border border-[color:var(--accent)]/15 bg-[var(--accent)]/[0.04] px-2 py-1.5">
                {validSetupImage ? (
                  <img
                    src={values.setupImageUrl.trim()}
                    alt=""
                    className="h-7 w-5 rounded-[1px] object-cover"
                  />
                ) : null}
                <span className="min-w-0 flex-1 space-y-0.5">
                  {setupRows.map((row) => (
                    <span
                      key={row.id}
                      className="block truncate text-[7px] text-white/45"
                    >
                      {row.label ? `${row.label}: ${row.value}` : row.value}
                    </span>
                  ))}
                </span>
              </div>
            ) : null}

            {game ? (
              <div className="mt-2 flex items-center gap-2 rounded-[2px] border border-[color:var(--accent)]/15 bg-[var(--accent)]/[0.04] px-2 py-1.5">
                {/^https?:\/\//i.test(values.currentGameImageUrl.trim()) ||
                values.currentGameImageUrl.trim().startsWith("/") ? (
                  <img
                    src={values.currentGameImageUrl.trim()}
                    alt=""
                    className="h-7 w-5 rounded-[1px] object-cover"
                  />
                ) : null}
                <span className="min-w-0 flex-1 truncate text-[8px] text-white/60">
                  {game}
                </span>
                <span className="h-1 w-1 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]" />
              </div>
            ) : null}

            <div className="mt-2 flex items-center justify-between rounded-[2px] border border-[color:var(--accent)]/15 bg-[var(--accent)]/[0.04] px-2 py-1.5 text-[8px] text-white/35">
              <span>sample.fallback</span>
              <span className="text-white/55">
                {values.setupLoads.trim() || "—"}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[color:var(--accent)]/15 px-3 py-2.5 text-[9px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-white/30">Accent</span>
              <span className="flex items-center gap-1.5 text-white/55">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-[1px]"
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
