import { MEDIA_UPLOAD_MESSAGE, mediaRemote } from "@/lib/media";
import { controlAuthorized } from "@/lib/control";
import { db } from "@/lib/db";
import { fieldErrors, videoUploadSchema } from "@/lib/validation";
import { CHUNK_BYTES } from "@/lib/videos";

// Movie uploads from the Personal Control app, in chunks (Cloudflare caps one
// request at 100 MB): start here, PUT chunks to ./[id], then POST ./[id]/finish.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Start an upload: creates the video row and returns its id and chunk size. */
export async function POST(request: Request) {
  if (!controlAuthorized(request)) return new Response("Not found", { status: 404 });
  if (mediaRemote()) {
    return Response.json({ ok: false, error: MEDIA_UPLOAD_MESSAGE, fieldErrors: { file: MEDIA_UPLOAD_MESSAGE } }, { status: 409 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.sisOnly === true) return Response.json({ ok: false, error: "Update Personal Control before uploading to the shared library." }, { status: 400 });
  const parsed = videoUploadSchema.safeParse(body ?? {});
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return Response.json(
      { ok: false, error: Object.values(errors)[0] ?? "Check the details", fieldErrors: errors },
      { status: 400 },
    );
  }

  const profile = await db.profile.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!profile) return Response.json({ ok: false, error: "No profile yet" }, { status: 400 });

  const video = await db.video.create({
    data: {
      profileId: profile.id,
      title: parsed.data.title,
      description: parsed.data.description.trim() || null,
      originalName: parsed.data.originalName,
      sizeBytes: BigInt(parsed.data.size),
      status: "uploading",
      visible: body?.visible === false ? false : true,
      category: parsed.data.category,
    },
    select: { id: true },
  });

  return Response.json({ ok: true, id: video.id, chunkSize: CHUNK_BYTES });
}
