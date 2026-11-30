import {
  Camera,
  Car,
  Cpu,
  Gamepad2,
  Music2,
  Plane,
  Sparkles,
  UserRound,
} from "lucide-react";

import type { PublicProfile } from "@/lib/profile";

type AboutSectionProps = {
  profile: PublicProfile;
  interests: string[];
};

function interestIcon(interest: string) {
  const lower = interest.toLowerCase();
  if (lower.includes("gam")) return Gamepad2;
  if (lower.includes("music") || lower.includes("audio")) return Music2;
  if (lower.includes("photo") || lower.includes("camera")) return Camera;
  if (lower.includes("tech") || lower.includes("code")) return Cpu;
  if (lower.includes("car")) return Car;
  if (lower.includes("travel") || lower.includes("trip")) return Plane;
  return Sparkles;
}

export function AboutSection({ profile, interests }: AboutSectionProps) {
  const visibleInterests = interests.slice(0, 6);

  return (
    <section
      id="about"
      className="dashboard-card motion-lift about-card relative flex min-h-[280px] flex-col overflow-hidden p-5 sm:p-6"
    >
      <div
        aria-hidden="true"
        className="about-card-glow pointer-events-none absolute inset-0"
      />

      <div className="relative z-10 flex items-center gap-2.5">
        <span className="dashboard-card-icon">
          <UserRound className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">
          About Me
        </h2>
      </div>

      <div className="relative z-10 mt-5 max-w-[62ch]">
        {profile.bio?.trim() ? (
          <p className="whitespace-pre-line text-[14px] leading-[1.8] text-white/72">
            {profile.bio}
          </p>
        ) : (
          <p className="text-[13px] leading-[1.8] text-white/35">
            The about section is waiting for a few words.
          </p>
        )}
      </div>

      {visibleInterests.length > 0 ? (
        <div className="relative z-10 mt-auto pt-6">
          <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-white/28">
            Interests
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {visibleInterests.map((interest) => {
              const Icon = interestIcon(interest);
              return (
                <span
                  key={interest}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.025] px-2.5 py-1.5 text-[10px] text-white/58"
                >
                  <Icon
                    className="h-3 w-3 text-[var(--accent)]/70"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  {interest}
                </span>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
