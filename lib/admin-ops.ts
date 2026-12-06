import "server-only";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { discordConfig } from "@/lib/discord";
import { resetAppActivityCache } from "@/lib/app-activity";
import { resetGameActivityCache } from "@/lib/game-activity";
import { PLATFORMS, defaultLinkLabel } from "@/lib/platforms";
import { resetSpotifyCache, spotifyConfig } from "@/lib/spotify";
import { BACKGROUNDS } from "@/lib/theme";
import {
  deleteUpload,
  keepExpiringImage,
  saveAudioUpload,
  saveImageUpload,
} from "@/lib/uploads";
import {
  backgroundTrackSchema,
  galleryPhotoSchema,
  galleryUploadSchema,
  linkSchema,
  postSchema,
  profileSchema,
  sisPasswordSchema,
  videoDetailsSchema,
} from "@/lib/validation";
import { deleteVideoFiles, queueVideo } from "@/lib/videos";

// Everything the old /admin pages did, for the Personal Control app (through
// /api/control/admin, which checks the control key first). There is one
// owner and one profile, so every write targets the first profile.

type Result = { ok: true; [key: string]: unknown } | { ok: false; error: string };

const fail = (error: string): Result => ({ ok: false, error });

function firstIssue(error: z.ZodError) {
  const issue = error.issues[0];
  if (!issue) return "Check the values.";
  const field = issue.path.join(".");
  return field ? `${field}: ${issue.message}` : issue.message;
}

async function profileId() {
  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return profile?.id ?? null;
}

function revalidateHome() {
  revalidatePath("/");
}

function revalidateMovies() {
  revalidatePath("/movies");
  revalidatePath("/");
}

/** A base64 upload from the app as a File, for the shared upload checks. */
function fileFrom(base64: string, name: string, type: string) {
  return new File([Buffer.from(base64, "base64")], name, { type });
}

// ------------------------------------------------------------------ reading

export async function adminSnapshot() {
  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: {
      displayName: true,
      headline: true,
      bio: true,
      avatarUrl: true,
      bannerUrl: true,
      interests: true,
      setupDetails: true,
      setupImageUrl: true,
      setupLoads: true,
      currentGameImageUrl: true,
      nowPlayingTitle: true,
      nowPlayingArtist: true,
      nowPlayingArtworkUrl: true,
      nowPlayingUrl: true,
      musicFavorites: true,
      gamingFavorites: true,
      gameProcesses: true,
      trackedApps: true,
      accentColor: true,
      backgroundStyle: true,
      glow: true,
      backgroundTrackUrl: true,
      backgroundTrackTitle: true,
      spotifyConnectedAt: true,
      sisPasswordHash: true,
      links: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, platform: true, label: true, url: true, visible: true, clicks: true },
      },
      galleryPhotos: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, imageUrl: true, caption: true, alt: true, visible: true },
      },
      posts: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, body: true, createdAt: true },
      },
      guestbookEntries: {
        orderBy: { createdAt: "desc" },
        take: 300,
        select: {
          id: true,
          name: true,
          message: true,
          approved: true,
          heldReason: true,
          likes: true,
          createdAt: true,
        },
      },
      videos: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          description: true,
          originalName: true,
          sizeBytes: true,
          status: true,
          progress: true,
          error: true,
          durationSec: true,
          visible: true,
          sisOnly: true,
          views: true,
          likes: true,
          createdAt: true,
        },
      },
      movieSuggestions: {
        orderBy: [{ status: "asc" }, { likes: "desc" }, { createdAt: "desc" }],
        select: { id: true, title: true, note: true, name: true, status: true, likes: true, createdAt: true },
      },
    },
  });
  if (!profile) return null;

  const { sisPasswordHash, videos, ...rest } = profile;
  return {
    ...rest,
    sisPasswordSet: Boolean(sisPasswordHash),
    videos: videos.map((video) => ({ ...video, sizeBytes: video.sizeBytes.toString() })),
    spotifyConfigured: spotifyConfig().configured,
    discordConfigured: discordConfig().configured,
    platforms: PLATFORMS.map(({ id, label, placeholder }) => ({ id, label, placeholder })),
    backgrounds: BACKGROUNDS.map(({ id, label }) => ({ id, label })),
  };
}

// ------------------------------------------------------------------ profile

export async function saveProfile(input: unknown): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  // Discord attachment links stop working after about a day; keep a copy.
  const [avatarUrl, bannerUrl, setupImageUrl, currentGameImageUrl] = await Promise.all([
    keepExpiringImage(parsed.data.avatarUrl),
    keepExpiringImage(parsed.data.bannerUrl),
    keepExpiringImage(parsed.data.setupImageUrl),
    keepExpiringImage(parsed.data.currentGameImageUrl),
  ]);

  await db.profile.update({
    where: { id },
    data: { ...parsed.data, avatarUrl, bannerUrl, setupImageUrl, currentGameImageUrl },
  });
  resetGameActivityCache();
  resetAppActivityCache();
  revalidateHome();
  return { ok: true };
}

export async function disconnectSpotify(): Promise<Result> {
  await db.profile.updateMany({ data: { spotifyRefreshToken: null, spotifyConnectedAt: null } });
  resetSpotifyCache();
  revalidateHome();
  return { ok: true };
}

// ------------------------------------------------------------ background track

export async function saveTrack(input: {
  title: string;
  file?: { name: string; base64: string } | null;
}): Promise<Result> {
  const parsed = backgroundTrackSchema.safeParse({ title: input.title });
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true, backgroundTrackUrl: true },
  });
  if (!profile) return fail("No profile yet");
  if (!input.file && !profile.backgroundTrackUrl) return fail("Choose an MP3 to upload.");

  let url = profile.backgroundTrackUrl;
  if (input.file) {
    const saved = await saveAudioUpload(fileFrom(input.file.base64, input.file.name, "audio/mpeg"));
    if (!saved.ok) return fail(saved.error);
    url = saved.url;
  }

  try {
    await db.profile.update({
      where: { id: profile.id },
      data: { backgroundTrackUrl: url, backgroundTrackTitle: parsed.data.title.trim() || null },
    });
  } catch (error) {
    if (input.file && url) await deleteUpload(url);
    throw error;
  }
  if (input.file && profile.backgroundTrackUrl) await deleteUpload(profile.backgroundTrackUrl);

  revalidateHome();
  return { ok: true };
}

export async function removeTrack(): Promise<Result> {
  const profile = await db.profile.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true, backgroundTrackUrl: true },
  });
  if (!profile) return fail("No profile yet");
  await db.profile.update({
    where: { id: profile.id },
    data: { backgroundTrackUrl: null, backgroundTrackTitle: null },
  });
  if (profile.backgroundTrackUrl) await deleteUpload(profile.backgroundTrackUrl);
  revalidateHome();
  return { ok: true };
}

// -------------------------------------------------------------------- links

export async function saveLink(input: { id?: string | null } & Record<string, unknown>): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const data = {
    platform: parsed.data.platform,
    url: parsed.data.url,
    label: parsed.data.label.trim() || defaultLinkLabel(parsed.data.platform),
    visible: parsed.data.visible,
  };

  if (input.id) {
    const result = await db.socialLink.updateMany({ where: { id: input.id, profileId: id }, data });
    if (result.count === 0) return fail("That link could not be found.");
  } else {
    const last = await db.socialLink.findFirst({
      where: { profileId: id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    await db.socialLink.create({ data: { ...data, profileId: id, position: (last?.position ?? -1) + 1 } });
  }
  revalidateHome();
  return { ok: true };
}

type Ordered = "socialLink" | "galleryPhoto";

async function moveItem(model: Ordered, itemId: string, direction: "up" | "down"): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const delegate = db[model] as unknown as {
    findMany(args: unknown): Promise<{ id: string; position: number }[]>;
    update(args: unknown): unknown;
  };
  const items = await delegate.findMany({
    where: { profileId: id },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, position: true },
  });
  const index = items.findIndex((item) => item.id === itemId);
  const neighbor = items[direction === "up" ? index - 1 : index + 1];
  const current = items[index];
  if (!current || !neighbor) return { ok: true };

  // Renumber everything so equal positions can't stop a swap.
  const order = items.map((item) => item.id);
  order[index] = neighbor.id;
  order[items.indexOf(neighbor)] = current.id;
  await db.$transaction(
    order.map((itemId, position) =>
      delegate.update({ where: { id: itemId }, data: { position } }),
    ) as never,
  );
  revalidateHome();
  return { ok: true };
}

async function renumber(model: Ordered, id: string) {
  const delegate = db[model] as unknown as {
    findMany(args: unknown): Promise<{ id: string }[]>;
    update(args: unknown): unknown;
  };
  const remaining = await delegate.findMany({
    where: { profileId: id },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  if (remaining.length === 0) return;
  await db.$transaction(
    remaining.map((item, position) =>
      delegate.update({ where: { id: item.id }, data: { position } }),
    ) as never,
  );
}

export const moveLink = (itemId: string, direction: "up" | "down") =>
  moveItem("socialLink", itemId, direction);

export async function deleteLink(itemId: string): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const result = await db.socialLink.deleteMany({ where: { id: itemId, profileId: id } });
  if (result.count > 0) await renumber("socialLink", id);
  revalidateHome();
  return { ok: true };
}

// ------------------------------------------------------------------- images

/** Upload one image (avatar, banner, setup or panel picture) and return its URL. */
export async function uploadImage(input: { name: string; base64: string }): Promise<Result> {
  const saved = await saveImageUpload(fileFrom(input.base64, input.name, "application/octet-stream"));
  return saved.ok ? { ok: true, url: saved.url } : fail(saved.error);
}

// ------------------------------------------------------------------- photos

export async function uploadPhoto(input: {
  name: string;
  base64: string;
  caption: string;
  alt: string;
  visible: boolean;
}): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const parsed = galleryUploadSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const saved = await saveImageUpload(fileFrom(input.base64, input.name, "application/octet-stream"));
  if (!saved.ok) return fail(saved.error);

  const last = await db.galleryPhoto.findFirst({
    where: { profileId: id },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  try {
    await db.galleryPhoto.create({
      data: {
        profileId: id,
        imageUrl: saved.url,
        caption: parsed.data.caption.trim() || null,
        alt: parsed.data.alt.trim() || null,
        visible: parsed.data.visible,
        position: (last?.position ?? -1) + 1,
      },
    });
  } catch (error) {
    await deleteUpload(saved.url);
    throw error;
  }
  revalidateHome();
  return { ok: true, url: saved.url };
}

export async function savePhoto(input: { id: string } & Record<string, unknown>): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const parsed = galleryPhotoSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  const existing = await db.galleryPhoto.findFirst({
    where: { id: input.id, profileId: id },
    select: { imageUrl: true },
  });
  if (!existing) return fail("That photo could not be found.");

  await db.galleryPhoto.update({
    where: { id: input.id },
    data: {
      imageUrl: parsed.data.imageUrl,
      caption: parsed.data.caption.trim() || null,
      alt: parsed.data.alt.trim() || null,
      visible: parsed.data.visible,
    },
  });
  if (existing.imageUrl !== parsed.data.imageUrl) await deleteUpload(existing.imageUrl);
  revalidateHome();
  return { ok: true };
}

export const movePhoto = (itemId: string, direction: "up" | "down") =>
  moveItem("galleryPhoto", itemId, direction);

export async function deletePhoto(itemId: string): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const photo = await db.galleryPhoto.findFirst({
    where: { id: itemId, profileId: id },
    select: { imageUrl: true },
  });
  if (!photo) return { ok: true };
  await db.galleryPhoto.delete({ where: { id: itemId } });
  await deleteUpload(photo.imageUrl);
  await renumber("galleryPhoto", id);
  revalidateHome();
  return { ok: true };
}

// -------------------------------------------------------------------- posts

export async function createPost(body: string): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  const parsed = postSchema.safeParse({ body });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  await db.post.create({ data: { profileId: id, body: parsed.data.body } });
  revalidateHome();
  revalidatePath("/feed.xml");
  return { ok: true };
}

export async function deletePost(postId: string): Promise<Result> {
  await db.post.deleteMany({ where: { id: postId } });
  revalidateHome();
  revalidatePath("/feed.xml");
  return { ok: true };
}

// ---------------------------------------------------------------- guestbook

export async function setGuestbookVisible(entryId: string, visible: boolean): Promise<Result> {
  const result = await db.guestbookEntry.updateMany({
    where: { id: entryId },
    data: visible ? { approved: true, heldReason: null } : { approved: false },
  });
  revalidateHome();
  return result.count > 0 ? { ok: true } : fail("That message could not be found.");
}

// ------------------------------------------------------------------- movies

export async function saveVideo(input: { id: string } & Record<string, unknown>): Promise<Result> {
  const parsed = videoDetailsSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const result = await db.video.updateMany({
    where: { id: input.id },
    data: {
      title: parsed.data.title,
      description: parsed.data.description.trim() || null,
      visible: parsed.data.visible,
      sisOnly: parsed.data.sisOnly,
    },
  });
  if (result.count === 0) return fail("That video could not be found.");
  revalidateMovies();
  revalidatePath(`/movies/${input.id}`);
  return { ok: true };
}

export async function deleteVideo(videoId: string): Promise<Result> {
  const video = await db.video.findUnique({
    where: { id: videoId },
    select: { id: true, fileName: true, posterName: true },
  });
  if (!video) return { ok: true };
  await db.video.delete({ where: { id: video.id } });
  await db.like.deleteMany({ where: { targetType: "video", targetId: video.id } }).catch(() => {});
  await deleteVideoFiles(video);
  revalidateMovies();
  return { ok: true };
}

export async function retryVideo(videoId: string): Promise<Result> {
  const result = await db.video.updateMany({
    where: { id: videoId, status: "failed" },
    data: { status: "queued", progress: 0, error: null },
  });
  if (result.count > 0) queueVideo(videoId);
  revalidateMovies();
  return result.count > 0 ? { ok: true } : fail("Only failed videos can be retried.");
}

export async function setSuggestionStatus(
  suggestionId: string,
  status: "open" | "added" | "declined",
): Promise<Result> {
  await db.movieSuggestion.updateMany({ where: { id: suggestionId }, data: { status } });
  revalidateMovies();
  return { ok: true };
}

export async function deleteSuggestion(suggestionId: string): Promise<Result> {
  const result = await db.movieSuggestion.deleteMany({ where: { id: suggestionId } });
  if (result.count > 0) {
    await db.like.deleteMany({ where: { targetType: "suggestion", targetId: suggestionId } });
  }
  revalidateMovies();
  return { ok: true };
}

/** Set or clear (null) the Sis Movies password. Changing it locks everyone out. */
export async function setSisPassword(password: string | null): Promise<Result> {
  const id = await profileId();
  if (!id) return fail("No profile yet");
  if (password === null) {
    await db.profile.update({ where: { id }, data: { sisPasswordHash: null } });
  } else {
    const parsed = sisPasswordSchema.safeParse({ password });
    if (!parsed.success) return fail(firstIssue(parsed.error));
    await db.profile.update({
      where: { id },
      data: { sisPasswordHash: await hashPassword(parsed.data.password) },
    });
  }
  revalidateMovies();
  return { ok: true };
}
