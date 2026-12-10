import { z } from "zod";

// Look and layout of the public page, edited from the Personal Control app's
// Customize tab (POST /api/control "design.update") and stored as JSON in
// Profile.design. Client-safe: no React, no server imports.

export const SECTIONS = [
  { id: "ticker", label: "Live ticker" },
  { id: "tasklist", label: "Open apps ($ tasklist)" },
  { id: "stats", label: "System activity gauges" },
  { id: "about", label: "About me" },
  { id: "music", label: "Currently listening" },
  { id: "guestbook", label: "Guestbook" },
  { id: "weather", label: "Weather" },
  { id: "setup", label: "My setup" },
  { id: "playing", label: "Currently playing" },
  { id: "recent", label: "Recently played" },
  { id: "latestVideo", label: "Latest upload" },
  { id: "photos", label: "Photo wall" },
  { id: "log", label: "Status log" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];
const SECTION_IDS = SECTIONS.map((section) => section.id) as [SectionId, ...SectionId[]];

/** Whole-site look: the dark blue bunny theme (default) or the green terminal. */
export const THEMES = ["bunny", "hacker"] as const;
export type ThemeId = (typeof THEMES)[number];

export const BANNER_TINTS = ["terminal", "mono", "original"] as const;
export const EFFECTS = ["rain", "scanlines", "sweep", "boot", "bannerDrift"] as const;
export type EffectId = (typeof EFFECTS)[number];

const link = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value) || /^\/[^\s]*$/.test(value), {
    message: "Links must start with https:// or /",
  });

const image = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => value === "" || value.startsWith("/") || /^https?:\/\/[^\s]+$/i.test(value), {
    message: "Images must be an https:// link or a /uploads/ path",
  });

export const customPanelSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{4,24}$/),
  title: z.string().trim().min(1, "Give the panel a title").max(40),
  body: z.string().max(2000).default(""),
  imageUrl: image.default(""),
  linkUrl: link.default(""),
  linkLabel: z.string().trim().max(40).default(""),
});

export type CustomPanel = z.infer<typeof customPanelSchema>;

export const siteDesignSchema = z.object({
  theme: z.enum(THEMES).default("bunny"),
  /** Typed line under the name in the hero ("" hides it). */
  tagline: z.string().trim().max(80).default(""),
  /** Bar across the top of the page ("" hides it). */
  announcement: z.string().trim().max(140).default(""),
  announcementUrl: link.default(""),
  bannerTint: z.enum(BANNER_TINTS).default("original"),
  /** Effects switched off; everything not listed stays on. */
  effectsOff: z.array(z.enum(EFFECTS)).max(EFFECTS.length).default([]),
  hidden: z.array(z.enum(SECTION_IDS)).max(SECTIONS.length).default([]),
  panels: z.array(customPanelSchema).max(12).default([]),
});

export type SiteDesign = z.infer<typeof siteDesignSchema>;

export const DEFAULT_DESIGN: SiteDesign = siteDesignSchema.parse({});

/** Stored JSON → a valid design (bad or missing values fall back to defaults). */
export function parseDesign(raw: unknown): SiteDesign {
  const parsed = siteDesignSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : DEFAULT_DESIGN;
}
