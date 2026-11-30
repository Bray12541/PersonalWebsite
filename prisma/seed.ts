import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";

import { hashPassword } from "../lib/auth/password";

const db = new PrismaClient();

const DEFAULT_LINKS = [
  { platform: "github", label: "GitHub", url: "https://github.com/bray" },
  { platform: "x", label: "X", url: "https://x.com/bray" },
  {
    platform: "instagram",
    label: "Instagram",
    url: "https://instagram.com/bray",
  },
  { platform: "telegram", label: "Telegram", url: "https://t.me/bray" },
  { platform: "email", label: "Email", url: "hello@example.com" },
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
          headline: "Design engineer building quiet, considered interfaces.",
          bio: "I design and build refined digital products — systems, interfaces and the small details that make them feel inevitable.\n\nCurrently taking on a small number of projects.",
          avatarUrl: "/avatar.jpg",
          bannerUrl: "/banner.jpg",
          location: "Remote — worldwide",
          status: "Available for select work",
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
