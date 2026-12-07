import { z } from "zod";

import * as ops from "@/lib/admin-ops";
import { createConnectTicket } from "@/lib/connect-ticket";
import { controlAuthorized } from "@/lib/control";
import { appOrigin } from "@/lib/discord";
import { watchLog } from "@/lib/watching";

// Everything the old /admin pages did, for the Personal Control app. Same
// guard as /api/control: this PC only, with the control key.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const id = z.string().min(1).max(64);
const direction = z.enum(["up", "down"]);
const upload = z.object({ name: z.string().min(1).max(255), base64: z.string().min(1).max(16_000_000) });

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("snapshot") }),
  z.object({ action: z.literal("profile.save"), profile: z.record(z.unknown()) }),
  z.object({ action: z.literal("spotify.connect") }),
  z.object({ action: z.literal("spotify.disconnect") }),
  z.object({ action: z.literal("discord.connect") }),
  z.object({ action: z.literal("track.save"), title: z.string().max(200), file: upload.nullable().optional() }),
  z.object({ action: z.literal("track.remove") }),
  z.object({ action: z.literal("image.upload"), file: upload }),
  z.object({ action: z.literal("link.save"), link: z.record(z.unknown()) }),
  z.object({ action: z.literal("link.move"), id, direction }),
  z.object({ action: z.literal("link.delete"), id }),
  z.object({
    action: z.literal("photo.upload"),
    file: upload,
    caption: z.string().max(400).default(""),
    alt: z.string().max(400).default(""),
    visible: z.boolean().default(true),
  }),
  z.object({ action: z.literal("photo.save"), photo: z.record(z.unknown()).and(z.object({ id })) }),
  z.object({ action: z.literal("photo.move"), id, direction }),
  z.object({ action: z.literal("photo.delete"), id }),
  z.object({ action: z.literal("post.create"), body: z.string().max(2000) }),
  z.object({ action: z.literal("post.delete"), id }),
  z.object({ action: z.literal("guestbook.visible"), id, visible: z.boolean() }),
  z.object({ action: z.literal("video.save"), video: z.record(z.unknown()).and(z.object({ id })) }),
  z.object({ action: z.literal("video.delete"), id }),
  z.object({ action: z.literal("video.retry"), id }),
  z.object({ action: z.literal("suggestion.status"), id, status: z.enum(["open", "added", "declined"]) }),
  z.object({ action: z.literal("suggestion.delete"), id }),
  z.object({ action: z.literal("sis.password"), password: z.string().max(200).nullable() }),
]);

function connectUrl(service: "spotify" | "discord") {
  const origin = appOrigin();
  if (!origin) return { ok: false, error: "Set APP_URL in .env first (the site's public address)." };
  const ticket = createConnectTicket(service);
  return { ok: true, url: `${origin}/admin/${service}/start?ticket=${ticket}` };
}

export async function POST(request: Request) {
  if (!controlAuthorized(request)) return new Response("Not found", { status: 404 });

  const body = await request.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const result = await (async () => {
    switch (input.action) {
      case "snapshot": {
        const snapshot = await ops.adminSnapshot();
        return snapshot
          ? { ok: true, ...snapshot, watchLog: watchLog() }
          : { ok: false, error: "No profile yet" };
      }
      case "profile.save":
        return ops.saveProfile(input.profile);
      case "spotify.connect":
        return connectUrl("spotify");
      case "spotify.disconnect":
        return ops.disconnectSpotify();
      case "discord.connect":
        return connectUrl("discord");
      case "track.save":
        return ops.saveTrack({ title: input.title, file: input.file ?? null });
      case "track.remove":
        return ops.removeTrack();
      case "image.upload":
        return ops.uploadImage(input.file);
      case "link.save":
        return ops.saveLink(input.link as { id?: string });
      case "link.move":
        return ops.moveLink(input.id, input.direction);
      case "link.delete":
        return ops.deleteLink(input.id);
      case "photo.upload":
        return ops.uploadPhoto({ ...input.file, caption: input.caption, alt: input.alt, visible: input.visible });
      case "photo.save":
        return ops.savePhoto(input.photo);
      case "photo.move":
        return ops.movePhoto(input.id, input.direction);
      case "photo.delete":
        return ops.deletePhoto(input.id);
      case "post.create":
        return ops.createPost(input.body);
      case "post.delete":
        return ops.deletePost(input.id);
      case "guestbook.visible":
        return ops.setGuestbookVisible(input.id, input.visible);
      case "video.save":
        return ops.saveVideo(input.video);
      case "video.delete":
        return ops.deleteVideo(input.id);
      case "video.retry":
        return ops.retryVideo(input.id);
      case "suggestion.status":
        return ops.setSuggestionStatus(input.id, input.status);
      case "suggestion.delete":
        return ops.deleteSuggestion(input.id);
      case "sis.password":
        return ops.setSisPassword(input.password);
    }
  })();

  return Response.json(result, {
    status: result.ok ? 200 : 400,
    headers: { "Cache-Control": "no-store" },
  });
}
