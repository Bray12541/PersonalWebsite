import { controlAuthorized } from "@/lib/control";
import { db } from "@/lib/db";
import { appendChunk, receivedBytes } from "@/lib/videos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

async function findUpload(id: string) {
  return db.video.findFirst({
    where: { id, status: "uploading" },
    select: { id: true, sizeBytes: true },
  });
}

/** How much has arrived, so an interrupted upload can resume. */
export async function GET(request: Request, { params }: Params) {
  if (!controlAuthorized(request)) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const video = await findUpload(id);
  if (!video) return Response.json({ ok: false, error: "Not found" }, { status: 404 });
  return Response.json({ ok: true, received: await receivedBytes(id) });
}

/** Append one chunk: PUT ?offset=<bytes already sent>. */
export async function PUT(request: Request, { params }: Params) {
  if (!controlAuthorized(request)) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const video = await findUpload(id);
  if (!video) return Response.json({ ok: false, error: "Not found" }, { status: 404 });

  const offset = Number(new URL(request.url).searchParams.get("offset"));
  if (!Number.isSafeInteger(offset) || offset < 0) {
    return Response.json({ ok: false, error: "Bad offset" }, { status: 400 });
  }

  const result = await appendChunk(id, offset, request.body, Number(video.sizeBytes));
  if (!result.ok) {
    return Response.json(
      { ok: false, error: result.error, received: result.received },
      { status: result.status },
    );
  }
  return Response.json({ ok: true, received: result.received });
}
