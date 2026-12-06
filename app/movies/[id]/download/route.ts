import { db } from "@/lib/db";
import { mediaRemote, signedMediaUrl } from "@/lib/media";
import { sisUnlocked } from "@/lib/sis-movies";
import { streamVideoFile } from "@/lib/videos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function attachment(video: { fileName: string | null; title: string }, request: Request) {
  return video.fileName ? streamVideoFile(video.fileName, request.headers.get("range")) : Promise.resolve(null);
}

function withDownloadHeaders(response: Response, title: string) {
  const headers = new Headers(response.headers);
  const safeName = title.replace(/[^a-zA-Z0-9 ._-]/g, "_").slice(0, 120) || "video";
  headers.set("Content-Type", "video/mp4");
  headers.set("Content-Disposition", 'attachment; filename="' + safeName + '.mp4"');
  headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const publicVideo = await db.video.findFirst({
    where: { id, visible: true, status: "ready" },
    select: { fileName: true, title: true, sisOnly: true },
  });
  if (publicVideo) {
    if (publicVideo.sisOnly && !(await sisUnlocked())) return new Response("Not found", { status: 404 });
    if (publicVideo.fileName && mediaRemote()) {
      const url = signedMediaUrl(publicVideo.fileName, publicVideo.title);
      if (url) return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
    }
    const response = await attachment(publicVideo, request);
    return response ? withDownloadHeaders(response, publicVideo.title) : new Response("Not found", { status: 404 });
  }

  return new Response("Not found", { status: 404 });
}
