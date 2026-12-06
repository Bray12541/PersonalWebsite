export const PLATFORMS = [
  { id: "github", label: "GitHub", placeholder: "https://github.com/you" },
  { id: "x", label: "X", placeholder: "https://x.com/you" },
  { id: "instagram", label: "Instagram", placeholder: "https://instagram.com/you" },
  { id: "telegram", label: "Telegram", placeholder: "https://t.me/you" },
  { id: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/you" },
  { id: "youtube", label: "YouTube", placeholder: "https://youtube.com/@you" },
  { id: "twitch", label: "Twitch", placeholder: "https://twitch.tv/you" },
  { id: "discord", label: "Discord", placeholder: "Your username, or https://discord.gg/invite" },
  { id: "roblox", label: "Roblox", placeholder: "https://www.roblox.com/users/123/profile" },
  { id: "steam", label: "Steam", placeholder: "https://steamcommunity.com/id/you" },
  { id: "dribbble", label: "Dribbble", placeholder: "https://dribbble.com/you" },
  { id: "behance", label: "Behance", placeholder: "https://behance.net/you" },
  { id: "figma", label: "Figma", placeholder: "https://figma.com/@you" },
  { id: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@you" },
  { id: "spotify", label: "Spotify", placeholder: "https://open.spotify.com/user/you" },
  { id: "threads", label: "Threads", placeholder: "https://threads.net/@you" },
  { id: "website", label: "Website", placeholder: "https://your.site" },
  { id: "email", label: "Email", placeholder: "you@example.com" },
] as const;

export type PlatformId = (typeof PLATFORMS)[number]["id"];

export const PLATFORM_IDS = PLATFORMS.map((platform) => platform.id);

const FALLBACK = {
  id: "website",
  label: "Website",
  placeholder: "https://your.site",
} as const;

export function platformMeta(id: string) {
  return PLATFORMS.find((platform) => platform.id === id) ?? FALLBACK;
}

export function defaultLinkLabel(id: string) {
  const meta = platformMeta(id);
  return meta.label;
}

export function displayHost(url: string) {
  try {
    const parsed = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`,
    );
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function isEmailPlatform(platform: string) {
  return platform === "email";
}
