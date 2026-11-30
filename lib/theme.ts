export const DEFAULT_ACCENT = "#8b5cf6";

export const ACCENT_PRESETS = [
  { value: "#8b5cf6", label: "Violet" },
  { value: "#6366f1", label: "Indigo" },
  { value: "#22d3ee", label: "Cyan" },
  { value: "#2dd4bf", label: "Teal" },
  { value: "#f43f5e", label: "Rose" },
  { value: "#fb923c", label: "Amber" },
  { value: "#e879f9", label: "Fuchsia" },
  { value: "#f8fafc", label: "White" },
] as const;

export const BACKGROUNDS = [
  {
    id: "aurora",
    label: "Aurora",
    hint: "Drifting colour fields",
  },
  { id: "grid", label: "Grid", hint: "Technical precision" },
  { id: "grain", label: "Grain", hint: "Film texture" },
  { id: "plain", label: "Plain", hint: "Pure darkness" },
] as const;

export type BackgroundId = (typeof BACKGROUNDS)[number]["id"];

export const BACKGROUND_IDS = BACKGROUNDS.map((background) => background.id);

export function isBackgroundId(value: string): value is BackgroundId {
  return BACKGROUND_IDS.includes(value as BackgroundId);
}

export function backgroundMeta(id: string) {
  return BACKGROUNDS.find((background) => background.id === id) ?? BACKGROUNDS[0];
}

const ACCENT_PATTERN = /^#[0-9a-f]{6}$/i;

export function safeAccent(value: string | null | undefined) {
  return value && ACCENT_PATTERN.test(value) ? value : DEFAULT_ACCENT;
}
