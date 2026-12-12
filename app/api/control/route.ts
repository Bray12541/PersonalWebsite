import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  controlAuthorized,
  readControlSettings,
  writeControlSettings,
} from "@/lib/control";
import {
  exportBackup,
  getControlSnapshot,
  restoreBackup,
} from "@/lib/control-data";
import { db } from "@/lib/db";
import { closeParties, listParties } from "@/lib/watch-party";
import { findWeatherPlace, resetWeatherCache } from "@/lib/weather";
import { resetGameActivityCache } from "@/lib/game-activity";
import { parseGameProcesses } from "@/lib/game-processes";
import { parseDesign, siteDesignSchema } from "@/lib/site-design";
import { BACKGROUND_IDS } from "@/lib/theme";
import { keepExpiringImage } from "@/lib/uploads";
import { profileSchema } from "@/lib/validation";
import { cancelVideoConversion, resumeVideoQueue } from "@/lib/videos";

// Private API for the Personal Control app on the host PC. Only answers
// requests made on this PC directly to 127.0.0.1 with the key from
// .data/control-token (see lib/control.ts); everything else gets a 404.

export const dynamic = "force-dynamic";

function notFound() {
  return new Response("Not found", { status: 404 });
}

function revalidatePublic() {
  revalidatePath("/");
  revalidatePath("/movies");
}

export async function GET(request: Request) {
  if (!controlAuthorized(request)) return notFound();
  return Response.json(await getControlSnapshot(), {
    headers: { "Cache-Control": "no-store" },
  });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("guestbook.approve"), id: z.string().min(1).max(64) }),
  z.object({ action: z.literal("guestbook.delete"), id: z.string().min(1).max(64) }),
  z.object({
    action: z.literal("settings.update"),
    patch: z
      .object({
        maintenance: z.boolean(),
        maintenanceMessage: z.string().max(200),
        pauseGames: z.boolean(),
        hideSpotify: z.boolean(),
        customStatus: z.string().max(48).nullable(),
        customStatusUntil: z.number().int().nullable(),
        videoQueuePaused: z.boolean(),
        partiesOff: z.boolean(),
      })
      .partial(),
  }),
  z.object({
    action: z.literal("games.add"),
    process: z.string().regex(/^[\w .()+-]{1,120}\.exe$/i),
    title: z.string().trim().max(80).regex(/^[^|\r\n]*$/),
  }),
  z.object({ action: z.literal("videos.cancel"), id: z.string().min(1).max(64) }),
  z.object({ action: z.literal("backup.export") }),
  z.object({ action: z.literal("design.get") }),
  // Watch parties: end one by code, or all of them.
  z.object({ action: z.literal("party.close"), code: z.string().max(20).optional() }),
  // The weather card's town ("" turns the card off). Kept private.
  z.object({ action: z.literal("weather.set"), place: z.string().trim().max(80) }),
  z.object({
    action: z.literal("design.update"),
    // The whole design: the app always sends every field.
    design: siteDesignSchema,
  }),
  z.object({
    action: z.literal("profile.update"),
    patch: profileSchema
      .pick({
        displayName: true,
        bio: true,
        avatarUrl: true,
        bannerUrl: true,
        accentColor: true,
        backgroundStyle: true,
        glow: true,
      })
      .partial(),
  }),
  z.object({ action: z.literal("backup.restore"), data: z.record(z.unknown()) }),
]);

export async function POST(request: Request) {
  if (!controlAuthorized(request)) return notFound();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 },
    );
  }

  const input = parsed.data;
  switch (input.action) {
    case "guestbook.approve": {
      const result = await db.guestbookEntry.updateMany({
        where: { id: input.id },
        data: { approved: true, heldReason: null },
      });
      revalidatePublic();
      return Response.json({ ok: result.count > 0 });
    }

    case "guestbook.delete": {
      const result = await db.guestbookEntry.deleteMany({ where: { id: input.id } });
      await db.like
        .deleteMany({ where: { targetType: "guestbook", targetId: input.id } })
        .catch(() => {});
      revalidatePublic();
      return Response.json({ ok: result.count > 0 });
    }

    case "settings.update": {
      const wasPaused = readControlSettings().videoQueuePaused;
      const settings = writeControlSettings(input.patch);
      if (wasPaused && !settings.videoQueuePaused) resumeVideoQueue();
      if ("pauseGames" in input.patch) resetGameActivityCache();
      if (settings.partiesOff) closeParties();
      revalidatePublic();
      return Response.json({ ok: true, settings });
    }

    case "games.add": {
      const profile = await db.profile.findFirst({
        orderBy: { createdAt: "asc" },
        select: { id: true, gameProcesses: true },
      });
      if (!profile) return Response.json({ ok: false, error: "No profile yet" }, { status: 404 });

      const exe = input.process.toLowerCase();
      const existing = parseGameProcesses(profile.gameProcesses).games;
      if (existing.some((game) => game.process === exe)) {
        return Response.json({ ok: true, alreadyListed: true });
      }

      const line = input.title ? `${exe} | ${input.title}` : exe;
      const current = (profile.gameProcesses ?? "").replace(/\s+$/, "");
      await db.profile.update({
        where: { id: profile.id },
        data: { gameProcesses: current ? `${current}\n${line}` : line },
      });
      resetGameActivityCache();
      revalidatePublic();
      return Response.json({ ok: true });
    }

    case "videos.cancel": {
      const found = await cancelVideoConversion(input.id);
      revalidatePublic();
      return Response.json({ ok: found });
    }

    case "design.get": {
      const profile = await db.profile.findFirst({
        orderBy: { createdAt: "asc" },
        select: {
          displayName: true,
          bio: true,
          avatarUrl: true,
          bannerUrl: true,
          accentColor: true,
          backgroundStyle: true,
          glow: true,
          design: true,
        },
      });
      if (!profile) return Response.json({ ok: false, error: "No profile yet" }, { status: 404 });
      const { design, ...rest } = profile;
      return Response.json({
        ok: true,
        profile: rest,
        design: parseDesign(design),
        backgrounds: BACKGROUND_IDS,
        weatherPlace: readControlSettings().weatherPlace ?? "",
      });
    }

    case "party.close": {
      const closed = closeParties(input.code);
      return Response.json({ ok: true, closed, parties: listParties() });
    }

    case "weather.set": {
      if (!input.place) {
        writeControlSettings({ weatherPlace: null });
        resetWeatherCache();
        revalidatePublic();
        return Response.json({ ok: true, region: null });
      }
      const found = await findWeatherPlace(input.place);
      if (!found) {
        return Response.json({ ok: false, error: "Couldn't find that town. Try the nearest bigger town." });
      }
      writeControlSettings({ weatherPlace: input.place });
      resetWeatherCache();
      revalidatePublic();
      return Response.json({ ok: true, region: found.region, place: found.name });
    }

    case "design.update": {
      const profile = await db.profile.findFirst({
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (!profile) return Response.json({ ok: false, error: "No profile yet" }, { status: 404 });
      const design = {
        ...input.design,
        panels: await Promise.all(
          input.design.panels.map(async (panel) => ({
            ...panel,
            imageUrl: await keepExpiringImage(panel.imageUrl),
          })),
        ),
      };
      await db.profile.update({ where: { id: profile.id }, data: { design } });
      revalidatePublic();
      return Response.json({ ok: true, design });
    }

    case "profile.update": {
      const profile = await db.profile.findFirst({
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (!profile) return Response.json({ ok: false, error: "No profile yet" }, { status: 404 });
      const patch = input.patch;
      const data = {
        ...patch,
        // Same as the admin form: expiring Discord links are copied to uploads.
        ...(patch.avatarUrl !== undefined
          ? { avatarUrl: await keepExpiringImage(patch.avatarUrl) }
          : {}),
        ...(patch.bannerUrl !== undefined
          ? { bannerUrl: await keepExpiringImage(patch.bannerUrl) }
          : {}),
      };
      await db.profile.update({ where: { id: profile.id }, data });
      revalidatePublic();
      revalidatePath("/opengraph-image");
      return Response.json({ ok: true });
    }

    case "backup.export":
      return new Response(await exportBackup(), {
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });

    case "backup.restore": {
      try {
        const counts = await restoreBackup(input.data);
        resetGameActivityCache();
        revalidatePublic();
        return Response.json({ ok: true, counts });
      } catch (error) {
        return Response.json(
          { ok: false, error: error instanceof Error ? error.message : "Restore failed" },
          { status: 400 },
        );
      }
    }
  }
}
