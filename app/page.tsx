import type { Metadata } from "next";

import { MaintenancePage, maintenanceOn } from "@/components/public/MaintenancePage";
import { ProfileCard } from "@/components/public/ProfileCard";
import { TerminalPage } from "@/components/public/TerminalPage";
import { appOrigin } from "@/lib/discord";
import { getPublicProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPublicProfile();
  if (!profile) return { title: "Personal" };

  const origin = appOrigin();
  const description =
    profile.headline?.trim() ||
    `What ${profile.displayName} is listening to and playing right now, plus a guestbook and movies.`;

  // The preview image is app/opengraph-image.tsx, rendered live per request.
  return {
    title: profile.displayName,
    description,
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    alternates: { types: { "application/rss+xml": "/feed.xml" } },
    openGraph: {
      title: profile.displayName,
      description,
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title: profile.displayName,
      description,
    },
  };
}

export default async function ProfilePage() {
  if (maintenanceOn()) return <MaintenancePage />;

  const profile = await getPublicProfile();

  if (!profile) {
    return (
      <TerminalPage>
        <p className="term-prompt">
          personal@localhost:~$ ./profile
        </p>
        <h1 className="terminal-title mt-4 text-[30px] font-bold leading-tight sm:text-[38px]">
          no_profile_found
          <span aria-hidden="true" className="terminal-caret ml-2" />
        </h1>
        <p className="mt-4 text-[12px] leading-[1.9] text-[color:var(--term-body)]">
          The terminal is empty. Sign in to the owner dashboard to create the
          profile.
        </p>
        <a href="/admin/login" className="term-button mt-8">
          <span aria-hidden="true">&gt;</span>
          owner_sign_in
        </a>
      </TerminalPage>
    );
  }

  return <ProfileCard profile={profile} />;
}
