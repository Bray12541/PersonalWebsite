import { z } from "zod";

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

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Add a display name")
    .max(48, "Keep the display name under 48 characters"),
  headline: optionalText(90, "Keep the headline under 90 characters"),
  bio: optionalText(600, "Keep the bio under 600 characters"),
  avatarUrl: imageSource,
  bannerUrl: imageSource,
  location: optionalText(60, "Keep the location under 60 characters"),
  status: optionalText(60, "Keep the status under 60 characters"),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-f]{6}$/i, "Pick a valid hex colour"),
  backgroundStyle: z.enum(BACKGROUND_IDS as [string, ...string[]]),
  glow: z.boolean(),
  showViews: z.boolean(),
});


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
