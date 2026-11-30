import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";

import { hashPassword } from "../lib/auth/password";

const db = new PrismaClient();

const DEFAULT_LINKS = [
  { platform: "instagram", label: "Instagram", url: "https://instagram.com/bray" },
  { platform: "x", label: "X", url: "https://x.com/bray" },
  { platform: "spotify", label: "Spotify", url: "https://open.spotify.com/user/bray" },
  { platform: "telegram", label: "Telegram", url: "https://t.me/bray" },
  { platform: "email", label: "Email", url: "hello@example.com" },
];

const DEFAULT_GALLERY = [
  {
    imageUrl: "/gallery/city-rain.jpg",
    caption: "City rain",
    alt: "Neon city street reflected in wet pavement at night",
  },
  {
    imageUrl: "/gallery/desk-night.jpg",
    caption: "Night desk",
    alt: "A dark gaming desk lit by violet and cyan monitor light",
  },
  {
    imageUrl: "/gallery/stage-lights.jpg",
    caption: "Stage lights",
    alt: "Concert crowd silhouettes under violet and cyan stage beams",
  },
  {
    imageUrl: "/gallery/vinyl.jpg",
    caption: "Side B",
    alt: "A vinyl record spinning on a turntable in low light",
  },
  {
    imageUrl: "/gallery/rain-window.jpg",
    caption: "Rain window",
    alt: "City bokeh seen through a rain-covered window at dusk",
  },
];

async function main() {
  const email = (process.env.OWNER_EMAIL ?? "owner@personal.local").trim();
  const existingOwner = await db.owner.findFirst();

  if (existingOwner) {
    console.log(`Owner already exists (${existingOwner.email}); nothing to do.`);
    return;
  }

  const providedPassword = process.env.OWNER_PASSWORD?.trim();
  const password =
    providedPassword && providedPassword.length > 0
      ? providedPassword
      : randomBytes(12).toString("base64url");

  if (!providedPassword) {
    console.log("\nGenerated owner password — store it now:\n");
    console.log(`  ${password}\n`);
  }

  const owner = await db.owner.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      profile: {
        create: {
          displayName: "Bray",
          headline: "Music, games, photographs, and the people who stop by.",
          bio: "I’m Bray. This is where I keep the things I keep coming back to — records that stay on repeat, games I lose an evening to, photographs from late walks, and notes from people who stop by.\n\nNo feed, no algorithm. Just a small corner of the internet that sounds like me.",
          avatarUrl: "/avatar.jpg",
          bannerUrl: "/banner.jpg",
          location: null,
          status: "Open to recommendations",
          handle: "Personal",
          interests: "Gaming, Music, Photography, Tech, Cars, Travel",
          setupDetails:
            "PC: Custom Build\nGPU: NVIDIA RTX 3060 12GB\nCPU: Ryzen 7 5700G\nRAM: 32GB",
          setupImageUrl: "/setup-pc.jpg",
          setupLoads: "42, 58, 61",
          currentGameImageUrl: "/gaming-cover.jpg",
          nowPlayingTitle: "Heaven or Las Vegas",
          nowPlayingArtist: "Cocteau Twins",
          nowPlayingArtworkUrl: "/gallery/vinyl.jpg",
          nowPlayingUrl: null,
          musicFavorites:
            "Heaven or Las Vegas — Cocteau Twins\nOncle Jazz — Men I Trust\nEndless Summer — The Midnight\nDisco Elysium (Original Soundtrack) — Sea Power",
          gamingFavorites:
            "Elden Ring — still wandering\nHades II — one more run\nCyberpunk 2077 — night city walks\nDisco Elysium — a second read",
          accentColor: "#8b5cf6",
          backgroundStyle: "aurora",
          glow: true,
          showViews: true,
        },
      },
    },
    include: { profile: true },
  });

  if (owner.profile) {
    await db.socialLink.createMany({
      data: DEFAULT_LINKS.map((link, index) => ({
        profileId: owner.profile!.id,
        platform: link.platform,
        label: link.label,
        url: link.url,
        position: index,
      })),
    });

    await db.galleryPhoto.createMany({
      data: DEFAULT_GALLERY.map((photo, index) => ({
        profileId: owner.profile!.id,
        imageUrl: photo.imageUrl,
        caption: photo.caption,
        alt: photo.alt,
        position: index,
      })),
    });
  }

  console.log(`Created owner ${owner.email} and the initial profile.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
