import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { BackgroundTrackForm } from "@/components/admin/BackgroundTrackForm";
import { MissingProfile } from "@/components/admin/MissingProfile";
import { PageHeader } from "@/components/admin/PageHeader";
import { ProfileEditor } from "@/components/admin/ProfileEditor";
import type { ProfileEditorValues } from "@/components/admin/profile-values";
import { buttonVariants } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { requireOwner } from "@/lib/auth/session";
import { configuredRedirectUri, discordConfig } from "@/lib/discord";
import { windowedProcessNames } from "@/lib/processes";
import { getOwnerProfile } from "@/lib/profile";
import { spotifyConfig, spotifyConfiguredRedirectUri } from "@/lib/spotify";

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

const SPOTIFY_NOTICES = {
  connected: {
    tone: "success",
    text: "Spotify connected. The listening panel now follows what you play.",
  },
  disconnected: {
    tone: "info",
    text: "Spotify disconnected. The listening panel shows your saved track again.",
  },
  error: {
    tone: "error",
    text: "Spotify connection failed. Check the app credentials and redirect URI, then try again.",
  },
  denied: {
    tone: "info",
    text: "Spotify access was not granted, so nothing changed.",
  },
  state: {
    tone: "error",
    text: "That connection link expired. Start the connection again.",
  },
} as const;

type NoticeKey = keyof typeof NOTICES;
type SpotifyNoticeKey = keyof typeof SPOTIFY_NOTICES;

function isNoticeKey(value: string): value is NoticeKey {
  return value in NOTICES;
}

function isSpotifyNoticeKey(value: string): value is SpotifyNoticeKey {
  return value in SPOTIFY_NOTICES;
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminProfilePage({
  searchParams,
}: {
  searchParams: Promise<{
    discord?: string | string[];
    spotify?: string | string[];
  }>;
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
  const discordParam = firstParam(params.discord);
  const spotifyParam = firstParam(params.spotify);
  const notice =
    spotifyParam && isSpotifyNoticeKey(spotifyParam)
      ? SPOTIFY_NOTICES[spotifyParam]
      : discordParam && isNoticeKey(discordParam)
        ? NOTICES[discordParam]
        : null;

  const initialValues: ProfileEditorValues = {
    displayName: profile.displayName,
    headline: profile.headline ?? "",
    bio: profile.bio ?? "",
    avatarUrl: profile.avatarUrl ?? "",
    bannerUrl: profile.bannerUrl ?? "",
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
    gameProcesses: profile.gameProcesses ?? "",
    trackedApps: profile.trackedApps ?? "",
    accentColor: profile.accentColor,
    backgroundStyle: profile.backgroundStyle,
    glow: profile.glow,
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
        spotifyConfigured={spotifyConfig().configured}
        spotifyConnectedAt={
          profile.spotifyRefreshToken && profile.spotifyConnectedAt
            ? profile.spotifyConnectedAt.toISOString()
            : null
        }
        spotifyRedirect={spotifyConfiguredRedirectUri()}
        runningApps={await windowedProcessNames()}
      />

      <div className="mt-5">
        <BackgroundTrackForm
          trackUrl={profile.backgroundTrackUrl}
          title={profile.backgroundTrackTitle ?? ""}
        />
      </div>
    </>
  );
}
