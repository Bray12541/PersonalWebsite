import { db } from "@/lib/db";
import { appendChunk, receivedBytes } from "@/lib/videos";

import { guardUpload } from "../guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function findUpload(id: string, ownerId: string) {
  return db.video.findFirst({
    where: { id, status: "uploading", profile: { ownerId } },
    select: { id: true, sizeBytes: true },
  });
}

/** How much has arrived, so an interrupted upload can resume. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardUpload(request);
  if (guard.error) return guard.error;
  const { id } = await params;
  const video = await findUpload(id, guard.owner.id);
  if (!video) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ received: await receivedBytes(id) });
}

/** Append one chunk: PUT ?offset=<bytes already sent>. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardUpload(request);
  if (guard.error) return guard.error;
  const { id } = await params;
  const video = await findUpload(id, guard.owner.id);
  if (!video) return Response.json({ error: "Not found" }, { status: 404 });

  const offset = Number(new URL(request.url).searchParams.get("offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return Response.json({ error: "Bad offset" }, { status: 400 });
  }

  const result = await appendChunk(
    id,
    offset,
    request.body,
    Number(video.sizeBytes),
  );
  if (!result.ok) {
    return Response.json(
      { error: result.error, received: result.received },
      { status: result.status },
    );
  }
  return Response.json({ received: result.received });
}
