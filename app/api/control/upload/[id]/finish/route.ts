import { revalidatePath } from "next/cache";

import { controlAuthorized } from "@/lib/control";
import { db } from "@/lib/db";
import { queueVideo, receivedBytes } from "@/lib/videos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** All chunks are in: hand the file to ffmpeg. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!controlAuthorized(request)) return new Response("Not found", { status: 404 });
  const { id } = await params;

  const video = await db.video.findFirst({
    where: { id, status: "uploading" },
    select: { id: true, sizeBytes: true },
  });
  if (!video) return Response.json({ ok: false, error: "Not found" }, { status: 404 });

  const received = await receivedBytes(id);
  if (received !== Number(video.sizeBytes)) {
    return Response.json({ ok: false, error: "Upload incomplete", received }, { status: 409 });
  }

  await db.video.update({ where: { id }, data: { status: "queued", progress: 0 } });
  queueVideo(id);
  revalidatePath("/movies");
  return Response.json({ ok: true });
}
