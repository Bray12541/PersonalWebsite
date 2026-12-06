import { db } from "@/lib/db";
import { sisUnlocked } from "@/lib/sis-movies";
import { streamVideoFile } from "@/lib/videos";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const video = await db.video.findFirst({
    where: { id, visible: true, status: "ready" },
    select: { posterName: true, sisOnly: true },
  });
  if (video?.sisOnly && !(await sisUnlocked())) {
    return new Response("Not found", { status: 404 });
  }
  const response = video?.posterName
    ? await streamVideoFile(video.posterName, null)
    : null;
  return response ?? new Response("Not found", { status: 404 });
}
