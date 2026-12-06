"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { resetAppActivityCache } from "@/lib/app-activity";
import { resetGameActivityCache } from "@/lib/game-activity";
import { resetSpotifyCache } from "@/lib/spotify";
import { deleteUpload, keepExpiringImage, saveAudioUpload } from "@/lib/uploads";
import {
  backgroundTrackSchema,
  fieldErrors,
  profileSchema,
} from "@/lib/validation";

export type ProfileActionState = {
  ok?: boolean;
  savedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

export async function updateProfileAction(
  _previous: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const { owner } = await requireOwner();

  const profile = await db.profile.findUnique({
    where: { ownerId: owner.id },
    select: { id: true },
  });

  if (!profile) {
    return { formError: "This account has no profile yet." };
  }

  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName") ?? "",
    headline: formData.get("headline") ?? "",
    bio: formData.get("bio") ?? "",
    avatarUrl: formData.get("avatarUrl") ?? "",
    bannerUrl: formData.get("bannerUrl") ?? "",
    interests: formData.get("interests") ?? "",
    setupDetails: formData.get("setupDetails") ?? "",
    setupImageUrl: formData.get("setupImageUrl") ?? "",
    setupLoads: formData.get("setupLoads") ?? "",
    currentGameImageUrl: formData.get("currentGameImageUrl") ?? "",
    nowPlayingTitle: formData.get("nowPlayingTitle") ?? "",
    nowPlayingArtist: formData.get("nowPlayingArtist") ?? "",
    nowPlayingArtworkUrl: formData.get("nowPlayingArtworkUrl") ?? "",
    nowPlayingUrl: formData.get("nowPlayingUrl") ?? "",
    musicFavorites: formData.get("musicFavorites") ?? "",
    gamingFavorites: formData.get("gamingFavorites") ?? "",
    gameProcesses: formData.get("gameProcesses") ?? "",
    trackedApps: formData.get("trackedApps") ?? "",
    accentColor: formData.get("accentColor") ?? "",
    backgroundStyle: formData.get("backgroundStyle") ?? "",
    glow: formData.get("glow") === "on",
  });

  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  // Discord attachment links stop working after about a day; keep a copy.
  const [avatarUrl, bannerUrl, setupImageUrl, currentGameImageUrl] =
    await Promise.all([
      keepExpiringImage(parsed.data.avatarUrl),
      keepExpiringImage(parsed.data.bannerUrl),
      keepExpiringImage(parsed.data.setupImageUrl),
      keepExpiringImage(parsed.data.currentGameImageUrl),
    ]);

  await db.profile.update({
    where: { id: profile.id },
    data: { ...parsed.data, avatarUrl, bannerUrl, setupImageUrl, currentGameImageUrl },
  });

  resetGameActivityCache();
  resetAppActivityCache();
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/profile");

  return { ok: true, savedAt: Date.now() };
}

export type TrackActionState = {
  ok?: boolean;
  savedAt?: number;
  formError?: string;
  fieldErrors?: Record<string, string>;
};

function revalidateTrack() {
  revalidatePath("/");
  revalidatePath("/admin/profile");
}

/**
 * Save the background music. A new MP3 replaces the old one; with no file,
 * only the label changes.
 */
export async function saveBackgroundTrackAction(
  _previous: TrackActionState,
  formData: FormData,
): Promise<TrackActionState> {
  const { owner } = await requireOwner();

  const parsed = backgroundTrackSchema.safeParse({
    title: formData.get("title") ?? "",
  });
  if (!parsed.success) {
    return {
      formError: "Check the highlighted fields.",
      fieldErrors: fieldErrors(parsed.error),
    };
  }

  const profile = await db.profile.findUnique({
    where: { ownerId: owner.id },
    select: { id: true, backgroundTrackUrl: true },
  });
  if (!profile) return { formError: "This account has no profile yet." };

  const file = formData.get("track");
  const hasFile = file instanceof File && file.size > 0;

  if (!hasFile && !profile.backgroundTrackUrl) {
    return { fieldErrors: { track: "Choose an MP3 to upload." } };
  }

  let url = profile.backgroundTrackUrl;
  if (hasFile) {
    const saved = await saveAudioUpload(file);
    if (!saved.ok) return { fieldErrors: { track: saved.error } };
    url = saved.url;
  }

  try {
    await db.profile.update({
      where: { id: profile.id },
      data: {
        backgroundTrackUrl: url,
        backgroundTrackTitle: parsed.data.title.trim() || null,
      },
    });
  } catch (error) {
    if (hasFile && url) await deleteUpload(url);
    throw error;
  }

  if (hasFile && profile.backgroundTrackUrl) {
    await deleteUpload(profile.backgroundTrackUrl);
  }

  revalidateTrack();
  return { ok: true, savedAt: Date.now() };
}

export async function removeBackgroundTrackAction() {
  const { owner } = await requireOwner();

  const profile = await db.profile.findUnique({
    where: { ownerId: owner.id },
    select: { id: true, backgroundTrackUrl: true },
  });
  if (!profile) return;

  await db.profile.update({
    where: { id: profile.id },
    data: { backgroundTrackUrl: null, backgroundTrackTitle: null },
  });
  if (profile.backgroundTrackUrl) {
    await deleteUpload(profile.backgroundTrackUrl);
  }

  revalidateTrack();
}

export async function disconnectSpotifyAction() {
  const { owner } = await requireOwner();

  await db.profile.updateMany({
    where: { ownerId: owner.id },
    data: { spotifyRefreshToken: null, spotifyConnectedAt: null },
  });

  resetSpotifyCache();
  revalidatePath("/");
  revalidatePath("/admin/profile");
  redirect("/admin/profile?spotify=disconnected");
}
