import { MEDIA_UPLOAD_MESSAGE, mediaRemote } from "@/lib/media";
import { db } from "@/lib/db";
import { fieldErrors, videoUploadSchema } from "@/lib/validation";
import { CHUNK_BYTES } from "@/lib/videos";

import { guardUpload } from "./guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Start an upload: creates the video row and returns its id and chunk size. */
export async function POST(request: Request) {
  const guard = await guardUpload(request);
  if (guard.error) return guard.error;
  if (mediaRemote()) {
    return Response.json({ ok: false, error: MEDIA_UPLOAD_MESSAGE, fieldErrors: { file: MEDIA_UPLOAD_MESSAGE } }, { status: 409 });
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const parsed = videoUploadSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return Response.json(
      { fieldErrors: fieldErrors(parsed.error) },
      { status: 400 },
    );
  }

  const profile = await db.profile.findUnique({
    where: { ownerId: guard.owner.id },
    select: { id: true },
  });
  if (!profile) return Response.json({ error: "No profile" }, { status: 400 });

  const video = await db.video.create({
    data: {
      profileId: profile.id,
      title: parsed.data.title,
      description: parsed.data.description.trim() || null,
      originalName: parsed.data.originalName,
      sizeBytes: BigInt(parsed.data.size),
      status: "uploading",
    },
    select: { id: true },
  });

  return Response.json({ id: video.id, chunkSize: CHUNK_BYTES });
}
