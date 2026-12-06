import "server-only";

import {
  siBehance,
  siDiscord,
  siDribbble,
  siRoblox,
  siSteam,
  siFigma,
  siGithub,
  siInstagram,
  siLinkedin,
  siSpotify,
  siTelegram,
  siThreads,
  siTiktok,
  siTwitch,
  siX,
  siYoutube,
} from "simple-icons";

const BRAND_PATHS: Record<string, string> = {
  github: siGithub.path,
  x: siX.path,
  instagram: siInstagram.path,
  telegram: siTelegram.path,
  linkedin: siLinkedin.path,
  youtube: siYoutube.path,
  twitch: siTwitch.path,
  discord: siDiscord.path,
  roblox: siRoblox.path,
  steam: siSteam.path,
  dribbble: siDribbble.path,
  behance: siBehance.path,
  figma: siFigma.path,
  tiktok: siTiktok.path,
  spotify: siSpotify.path,
  threads: siThreads.path,
};

export function getBrandPath(platform: string) {
  return BRAND_PATHS[platform] ?? null;
}
