import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/lib/db";
import { mediaRemote, verifyMediaRequest } from "@/lib/media";
import { pcReportSchema, savePcReport } from "@/lib/pc-report";

// Reports from the movie server (deploy/media/media-server.mjs) when the
// movie files live on another PC. Every request is signed with MEDIA_SECRET
// and only touches video rows.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const id = z.string().min(1).max(64);
const fileName = z.string().regex(/^[a-f0-9]{32}\.(mp4|webm)$/);
const posterName = z.string().regex(/^[a-f0-9]{32}\.jpg$/);

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    title: z.string().trim().min(1).max(120),
    originalName: z.string().trim().min(1).max(255),
    size: z.number().int().positive(),
    sisOnly: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("status"),
    id,
    status: z.enum(["processing", "ready", "failed"]),
    progress: z.number().int().min(0).max(100).optional(),
    error: z.string().max(300).nullable().optional(),
    fileName: fileName.optional(),
    posterName: posterName.nullable().optional(),
    durationSec: z.number().int().positive().nullable().optional(),
  }),
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("pc"), report: pcReportSchema }),
]);

export async function POST(request: Request) {
  if (!mediaRemote()) return new Response("Not found", { status: 404 });
  const text = await request.text();
  if (text.length > 1_000_000 || !verifyMediaRequest(request, text)) {
    return new Response("Not found", { status: 404 });
  }

  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {}
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid" }, { status: 400 });
  }
  const input = parsed.data;

  if (input.action === "pc") {
    savePcReport(input.report);
    return Response.json({ ok: true });
  }

  if (input.action === "list") {
    const videos = await db.video.findMany({
      select: { id: true, status: true, fileName: true, posterName: true },
    });
    return Response.json({ ok: true, videos });
  }

  if (input.action === "register") {
    const profile = await db.profile.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
    if (!profile) return Response.json({ ok: false, error: "No profile yet" }, { status: 400 });
    const video = await db.video.create({
      data: {
        profileId: profile.id,
        title: input.title,
        originalName: input.originalName,
        sizeBytes: BigInt(input.size),
        status: "queued",
        sisOnly: input.sisOnly,
      },
      select: { id: true },
    });
    revalidatePath("/movies");
    return Response.json({ ok: true, id: video.id });
  }

  const data: Record<string, unknown> = { status: input.status };
  if (input.progress !== undefined) data.progress = input.status === "ready" ? 100 : Math.min(99, input.progress);
  if (input.status === "processing") data.error = null;
  if (input.status === "failed") data.error = input.error ?? "Conversion failed";
  if (input.status === "ready") {
    if (!input.fileName) return Response.json({ ok: false, error: "fileName is required" }, { status: 400 });
    data.fileName = input.fileName;
    data.posterName = input.posterName ?? null;
    data.durationSec = input.durationSec ?? null;
    data.error = null;
  }
  const result = await db.video.updateMany({ where: { id: input.id }, data });
  if (input.status === "ready") {
    revalidatePath("/movies");
    revalidatePath("/");
  }
  // gone: the video was deleted on the site; the movie server drops its files.
  return Response.json({ ok: true, gone: result.count === 0 });
}
