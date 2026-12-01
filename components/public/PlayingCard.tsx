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
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <Gamepad2
              className="h-4 w-4"
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              in_rotation
            </h2>
            <p className="term-label mt-1">{"// last_session"}</p>
          </div>
        </div>
      </div>

      {game ? (
        <div className="mt-4 flex min-w-0 flex-1 items-center gap-4">
          <div className="term-media relative h-[108px] w-[82px] shrink-0 overflow-hidden">
            <img
              src={cover}
              alt={`Cover for ${game.title}`}
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#010402]/85 via-transparent to-transparent" />
            <span className="absolute bottom-1.5 left-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[color:var(--term-bright)]">
              {initial}
            </span>
          </div>
          <div className="min-w-0">
            <p className="line-clamp-2 text-[15px] font-semibold leading-tight text-[color:var(--term-bright)]">
              {game.title}
            </p>
            <p className="mt-2 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
              <span
                aria-hidden="true"
                className="terminal-led h-1.5 w-1.5"
              />
              playing_now
            </p>
            <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-[color:var(--term-body)]">
              {game.detail}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-5 text-center">
          <HardDrive
            className="h-5 w-5 text-[var(--accent)]/25"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="mt-2 font-mono text-[10px] text-[color:var(--term-muted)]">
            nothing_in_rotation
          </p>
        </div>
      )}
    </section>
  );
}
