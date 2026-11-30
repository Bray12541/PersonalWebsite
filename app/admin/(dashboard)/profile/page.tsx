import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { MissingProfile } from "@/components/admin/MissingProfile";
import { PageHeader } from "@/components/admin/PageHeader";
import { ProfileEditor } from "@/components/admin/ProfileEditor";
import type { ProfileEditorValues } from "@/components/admin/profile-values";
import { buttonVariants } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { requireOwner } from "@/lib/auth/session";
import { configuredRedirectUri, discordConfig } from "@/lib/discord";
import { getOwnerProfile } from "@/lib/profile";

export const metadata: Metadata = { title: "Profile" };

const NOTICES = {
  connected: {
    tone: "success",
    text: "Discord avatar and banner imported.",
  },
  error: {
    tone: "error",
    text: "Discord connection failed. Check the app credentials and try again.",
  },
  state: {
    tone: "error",
    text: "That connection link expired. Start the connection again.",
  },
  empty: {
    tone: "info",
    text: "Discord did not return an avatar or banner to import.",
  },
} as const;

type NoticeKey = keyof typeof NOTICES;

function isNoticeKey(value: string): value is NoticeKey {
  return value in NOTICES;
}

export default async function AdminProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ discord?: string | string[] }>;
}) {
  const { owner } = await requireOwner();
  const profile = await getOwnerProfile(owner.id);

  if (!profile) {
    return (
      <>
        <PageHeader
          eyebrow="Content"
          title="Profile"
          description="Everything here is public. Validation runs on the server before anything is published."
        />
        <MissingProfile />
      </>
    );
  }

  const params = await searchParams;
  const discordParam = Array.isArray(params.discord)
    ? params.discord[0]
    : params.discord;
  const notice =
    discordParam && isNoticeKey(discordParam) ? NOTICES[discordParam] : null;

  const initialValues: ProfileEditorValues = {
    displayName: profile.displayName,
    headline: profile.headline ?? "",
    bio: profile.bio ?? "",
    avatarUrl: profile.avatarUrl ?? "",
    bannerUrl: profile.bannerUrl ?? "",
    location: profile.location ?? "",
    status: profile.status ?? "",
    handle: profile.handle,
    interests: profile.interests,
    setupDetails: profile.setupDetails,
    setupImageUrl: profile.setupImageUrl,
    setupLoads: profile.setupLoads,
    currentGameImageUrl: profile.currentGameImageUrl,
    nowPlayingTitle: profile.nowPlayingTitle ?? "",
    nowPlayingArtist: profile.nowPlayingArtist ?? "",
    nowPlayingArtworkUrl: profile.nowPlayingArtworkUrl ?? "",
    nowPlayingUrl: profile.nowPlayingUrl ?? "",
    musicFavorites: profile.musicFavorites ?? "",
    gamingFavorites: profile.gamingFavorites ?? "",
    accentColor: profile.accentColor,
    backgroundStyle: profile.backgroundStyle,
    glow: profile.glow,
    showViews: profile.showViews,
  };

  const { configured } = discordConfig();

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Profile"
        description="Everything here is public. Validation runs on the server before anything is published."
        actions={
          <Link
            href="/"
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            View profile
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />

      {notice ? (
        <div className="mb-5">
          <FormMessage tone={notice.tone}>{notice.text}</FormMessage>
        </div>
      ) : null}

      <ProfileEditor
        initialValues={initialValues}
        discordConfigured={configured}
        discordRedirect={configuredRedirectUri()}
      />
    </>
  );
}
