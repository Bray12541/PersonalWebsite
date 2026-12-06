import { z } from "zod";

import { parseGameProcesses } from "@/lib/game-processes";
import { parseTrackedApps } from "@/lib/tracked-apps";
import { BACKGROUND_IDS } from "@/lib/theme";
import { PLATFORM_IDS } from "@/lib/platforms";

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).default("");

const imageSource = z
  .string()
  .trim()
  .max(2048, "That image URL is too long")
  .refine(
    (value) =>
      value === "" ||
      value.startsWith("/") ||
      /^https?:\/\/[^\s]+$/i.test(value),
    "Use an https:// link or a path starting with /",
  )
  .default("");

const optionalUrl = z
  .string()
  .trim()
  .max(2048, "That link is too long")
  .refine(
    (value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value),
    "Use a full link starting with https://",
  )
  .default("");

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Add a display name")
    .max(48, "Keep the display name under 48 characters"),
  headline: optionalText(90, "Keep the headline under 90 characters"),
  bio: optionalText(1200, "Keep the bio under 1200 characters"),
  avatarUrl: imageSource,
  bannerUrl: imageSource,
  interests: optionalText(400, "Keep the interests under 400 characters"),
  setupDetails: optionalText(
    1000,
    "Keep the setup details under 1000 characters",
  ),
  setupImageUrl: imageSource,
  setupLoads: z
    .string()
    .trim()
    .max(32, "Use three percentages like 42, 58, 61")
    .refine(
      (value) =>
        value === "" ||
        /^\d{1,3}(\s*,\s*\d{1,3}){2}$/.test(value),
      "Use three percentages like 42, 58, 61",
    )
    .default("42, 58, 61"),
  currentGameImageUrl: imageSource,
  nowPlayingTitle: optionalText(80, "Keep the track title under 80 characters"),
  nowPlayingArtist: optionalText(80, "Keep the artist under 80 characters"),
  nowPlayingArtworkUrl: imageSource,
  nowPlayingUrl: optionalUrl,
  musicFavorites: optionalText(1200, "Keep the music list under 1200 characters"),
  gamingFavorites: optionalText(1200, "Keep the gaming list under 1200 characters"),
  gameProcesses: optionalText(4000, "Keep the game list under 4000 characters").superRefine(
    (value, context) => {
      const issue = parseGameProcesses(value).issues[0];
      if (issue) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: issue.message });
      }
    },
  ),
  trackedApps: optionalText(2000, "Keep the app list under 2000 characters").superRefine(
    (value, context) => {
      const issue = parseTrackedApps(value).issues[0];
      if (issue) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: issue.message });
      }
    },
  ),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-f]{6}$/i, "Pick a valid hex colour"),
  backgroundStyle: z.enum(BACKGROUND_IDS as [string, ...string[]]),
  glow: z.boolean(),
});

export const DISCORD_HANDLE = /^@?[a-z0-9_.]{2,32}$/i;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const linkSchema = z
  .object({
    platform: z.enum(PLATFORM_IDS as [string, ...string[]], {
      message: "Pick a platform",
    }),
    url: z
      .string()
      .trim()
      .min(1, "Add a URL")
      .max(2048, "That URL is too long"),
    label: z.string().trim().max(40, "Keep the label under 40 characters").default(""),
    visible: z.boolean().default(true),
  })
  .superRefine((value, context) => {
    if (value.platform === "email") {
      if (
        !EMAIL_PATTERN.test(value.url) &&
        !/^mailto:[^\s]+@[^\s]+$/i.test(value.url)
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["url"],
          message: "Use an email address like you@example.com",
        });
      }
      return;
    }

    // Discord usernames have no public profile URL, so a bare handle is fine.
    if (value.platform === "discord" && DISCORD_HANDLE.test(value.url)) {
      return;
    }

    if (!/^https?:\/\//i.test(value.url)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message: "Use a full link starting with https://",
      });
      return;
    }

    try {
      new URL(value.url);
    } catch {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message: "That URL is not valid",
      });
    }
  });

export const galleryPhotoSchema = z.object({
  imageUrl: z
    .string()
    .trim()
    .min(1, "Add an image URL")
    .max(2048, "That image URL is too long")
    .refine(
      (value) => value.startsWith("/") || /^https?:\/\/[^\s]+$/i.test(value),
      "Use an https:// link or a path starting with /",
    ),
  caption: optionalText(120, "Keep the caption under 120 characters"),
  alt: optionalText(160, "Keep the alt text under 160 characters"),
  visible: z.boolean().default(true),
});

/** Caption, alt text and visibility for photos uploaded from a device. */
export const galleryUploadSchema = galleryPhotoSchema.omit({ imageUrl: true });

export const backgroundTrackSchema = z.object({
  title: optionalText(80, "Keep the track label under 80 characters"),
});

/** A public guestbook message. Links are refused to keep spam out. */
export const guestbookSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Add a name")
    .max(40, "Keep the name under 40 characters"),
  message: z
    .string()
    .trim()
    .min(2, "Write a message")
    .max(280, "Keep it under 280 characters")
    .refine(
      (value) => !/(https?:\/\/|www\.|\.(com|net|org|ru|xyz|io)\b)/i.test(value),
      "Links aren't allowed in the guestbook",
    ),
});

const NO_LINKS = /(https?:\/\/|www\.|\.(com|net|org|ru|xyz|io))/i;

/** A visitor's suggestion for Movies & more. */
export const movieSuggestionSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "What should be added?")
    .max(120, "Keep the title under 120 characters")
    .refine((value) => !NO_LINKS.test(value), "Links aren't allowed"),
  note: z
    .string()
    .trim()
    .max(300, "Keep the note under 300 characters")
    .refine((value) => !NO_LINKS.test(value), "Links aren't allowed")
    .default(""),
  name: z.string().trim().max(40, "Keep the name under 40 characters").default(""),
});

/** Starting a chunked video upload in the admin. */
export const videoUploadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Add a title")
    .max(120, "Keep the title under 120 characters"),
  description: optionalText(1000, "Keep the description under 1000 characters"),
  originalName: z.string().trim().min(1).max(255),
  size: z
    .number()
    .int()
    .positive("That file is empty")
    .max(60 * 1024 * 1024 * 1024, "Videos can be up to 60 GB"),
});

/** Editing a video's details in the admin. */
export const videoDetailsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Add a title")
    .max(120, "Keep the title under 120 characters"),
  description: optionalText(1000, "Keep the description under 1000 characters"),
  visible: z.boolean().default(true),
  sisOnly: z.boolean().default(false),
});

export const sisPasswordSchema = z.object({
  password: z
    .string()
    .min(6, "Use at least 6 characters")
    .max(128, "Keep it under 128 characters"),
});

export const postSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write something first")
    .max(500, "Keep posts under 500 characters"),
});

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z
      .string()
      .min(10, "Use at least 10 characters")
      .max(200, "That password is too long"),
    confirmPassword: z.string().min(1, "Repeat the new password"),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password you have not used here",
  });

export const emailChangeSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter an email address")
    .max(200, "That email is too long")
    .regex(EMAIL_PATTERN, "Use an email address like you@example.com"),
  currentPassword: z.string().min(1, "Enter your current password"),
});

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter your email").max(200),
  password: z.string().min(1, "Enter your password").max(200),
});

export function fieldErrors(
  error: z.ZodError,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}
