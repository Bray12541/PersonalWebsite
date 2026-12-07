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

import { SocialIcon } from "@/components/public/SocialIcon";
import { defaultLinkLabel } from "@/lib/platforms";
import type { PublicProfile } from "@/lib/profile";
import { DISCORD_HANDLE } from "@/lib/validation";
import { ThemeText } from "@/components/public/ThemeText";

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

/** A Discord username has no profile URL, so it is shown, not linked. */
function isHandle(platform: string, url: string) {
  return platform === "discord" && DISCORD_HANDLE.test(url.trim());
}

export function AboutSection({ profile, interests }: AboutSectionProps) {
  const visibleInterests = interests.slice(0, 6);
  const links = profile.links;

  return (
    <section
      id="about"
      className="dashboard-card motion-lift about-card relative flex min-h-[280px] flex-col overflow-hidden p-5 sm:p-6"
    >
      <div
        aria-hidden="true"
        className="about-card-glow pointer-events-none absolute inset-0"
      />

      <div className="relative z-10 flex items-center gap-3">
        <span className="term-card-icon">
          <UserRound className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <h2 className="term-heading">
          <span aria-hidden="true" className="term-accent">
            $
          </span>
          <ThemeText hacker="about_me" bunny="🐰 About me" />
        </h2>
      </div>

      <div className="relative z-10 mt-5 max-w-[62ch]">
        {profile.bio?.trim() ? (
          <p className="whitespace-pre-line text-[13px] leading-[1.9] text-[color:var(--term-body)]">
            {profile.bio}
          </p>
        ) : (
          <p className="text-[12px] leading-[1.9] text-[color:var(--term-muted)]">
            bio.txt is empty. Add a few words in the admin.
          </p>
        )}
      </div>

      {links.length > 0 ? (
        <div className="relative z-10 mt-5">
          <p className="term-label"><ThemeText hacker="// find_me" bunny="find me here" /></p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {links.map((link) => {
              const label = link.label?.trim() || defaultLinkLabel(link.platform);
              const icon = (
                <SocialIcon
                  platform={link.platform}
                  className="h-3.5 w-3.5 text-[var(--accent)]"
                />
              );

              return (
                <li key={link.id}>
                  {!isHandle(link.platform, link.url) ? (
                    <a
                      href={`/go/${link.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="term-link-button"
                    >
                      {icon}
                      {label}
                      <span aria-hidden="true" className="text-[var(--accent)]/60">
                        ↗
                      </span>
                    </a>
                  ) : (
                    // A bare handle (e.g. a Discord username) has no link.
                    <span className="term-link-button" title={`${label} username`}>
                      {icon}
                      <span className="sr-only">{label}: </span>
                      {link.url.trim().replace(/^@?/, "@")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {visibleInterests.length > 0 ? (
        <div className="relative z-10 mt-auto pt-6">
          <p className="term-label"><ThemeText hacker="// interests" bunny="things I like" /></p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {visibleInterests.map((interest) => {
              const Icon = interestIcon(interest);
              return (
                <span key={interest} className="term-chip">
                  <Icon
                    className="h-3 w-3 text-[var(--accent)]/80"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <span aria-hidden="true" className="text-[var(--accent)]/70">
                    #
                  </span>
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
