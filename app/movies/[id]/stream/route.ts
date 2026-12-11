import { db } from "@/lib/db";
import { mediaRemote, signedMediaUrl } from "@/lib/media";
import { streamVideoFile } from "@/lib/videos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const video = await db.video.findFirst({
    where: { id, visible: true, status: "ready", sisOnly: false },
    select: { fileName: true },
  });
  if (video?.fileName && mediaRemote()) {
    const url = signedMediaUrl(video.fileName);
    if (url) return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
  }
  const response = video?.fileName
    ? await streamVideoFile(video.fileName, request.headers.get("range"))
    : null;
  return response ?? new Response("Not found", { status: 404 });
}
