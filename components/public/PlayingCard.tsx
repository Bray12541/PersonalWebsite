/* eslint-disable @next/next/no-img-element */

import { Gamepad2, HardDrive } from "lucide-react";

import { safeImage } from "@/lib/image-source";
import { parseGame } from "@/lib/profile-format";
import type { PublicProfile } from "@/lib/profile";

export function PlayingCard({ profile }: { profile: PublicProfile }) {
  const game = parseGame(profile.gamingFavorites);
  const cover = safeImage(profile.currentGameImageUrl, "/gaming-cover.jpg");
  const initial = game?.title.trim().charAt(0).toUpperCase() || "G";

  return (
    <section
      id="gaming"
      className="dashboard-card motion-lift flex min-h-[180px] flex-col overflow-hidden p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="dashboard-card-icon">
            <Gamepad2
              className="h-4 w-4"
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </span>
          <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">
            Currently Playing
          </h2>
        </div>
        <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-white/25">
          In rotation
        </span>
      </div>

      {game ? (
        <div className="mt-4 flex min-w-0 flex-1 items-center gap-4">
          <div className="relative h-[108px] w-[82px] shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0d0a14]">
            <img
              src={cover}
              alt={`Cover for ${game.title}`}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08060d]/80 via-transparent to-transparent" />
            <span className="absolute bottom-2 left-2 font-display text-[9px] font-semibold uppercase tracking-[0.18em] text-white/75">
              {initial}
            </span>
          </div>
          <div className="min-w-0">
            <p className="line-clamp-2 font-display text-[16px] font-semibold leading-tight tracking-[-0.02em] text-white/88">
              {game.title}
            </p>
            <p className="mt-2 flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-white/40">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-300"
              />
              Playing now
            </p>
            <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-white/35">
              {game.detail}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-5 text-center">
          <HardDrive
            className="h-5 w-5 text-white/18"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="mt-2 text-[11px] text-white/35">
            Nothing in rotation right now.
          </p>
        </div>
      )}
    </section>
  );
}
