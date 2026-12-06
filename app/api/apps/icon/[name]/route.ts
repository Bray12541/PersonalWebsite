import { getAppIcon } from "@/lib/app-activity";
import { TRACKED_APP_PROCESS } from "@/lib/tracked-apps";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  if (!TRACKED_APP_PROCESS.test(name)) {
    return new Response("Not found", { status: 404 });
  }

  const icon = await getAppIcon(name);
  if (!icon) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(icon), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
