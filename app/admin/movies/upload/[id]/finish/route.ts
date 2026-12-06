import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { queueVideo, receivedBytes } from "@/lib/videos";

import { guardUpload } from "../../guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** All chunks are in: hand the file to ffmpeg. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardUpload(request);
  if (guard.error) return guard.error;
  const { id } = await params;

  const video = await db.video.findFirst({
    where: { id, status: "uploading", profile: { ownerId: guard.owner.id } },
    select: { id: true, sizeBytes: true },
  });
  if (!video) return Response.json({ error: "Not found" }, { status: 404 });

  const received = await receivedBytes(id);
  if (received !== Number(video.sizeBytes)) {
    return Response.json({ error: "Upload incomplete", received }, { status: 409 });
  }

  await db.video.update({
    where: { id },
    data: { status: "queued", progress: 0 },
  });
  queueVideo(id);
  revalidatePath("/admin/movies");
  return Response.json({ ok: true });
}
