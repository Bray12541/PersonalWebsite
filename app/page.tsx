import type { Metadata } from "next";

import { ProfileCard } from "@/components/public/ProfileCard";
import { TerminalPage } from "@/components/public/TerminalPage";
import { appOrigin } from "@/lib/discord";
import { getPublicProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

function absoluteImage(url: string | null, origin: string | null) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (origin && url.startsWith("/")) return `${origin}${url}`;
  return null;
}

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getPublicProfile();
  if (!profile) return { title: "Personal" };

  const origin = appOrigin();
  const image = absoluteImage(profile.bannerUrl ?? profile.avatarUrl, origin);
  const description =
    profile.headline?.trim() ||
    profile.bio?.trim().slice(0, 160) ||
    "A personal corner of the internet: music, games, photos and notes.";

  return {
    title: profile.displayName,
    description,
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    openGraph: {
      title: profile.displayName,
      description,
      type: "profile",
      ...(image ? { images: [{ url: image }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: profile.displayName,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function ProfilePage() {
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
