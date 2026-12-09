import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { markOnline, onlineCount } from "@/lib/online";
import { visitorId } from "@/lib/visitor";

// "Here now" on the public pages. POST is an open tab's heartbeat
// ({ leaving: true } when it closes); both methods return only the count.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  return Response.json({ count: onlineCount() }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  let leaving = false;
  try {
    const body = (await request.json()) as { leaving?: unknown };
    leaving = body?.leaving === true;
  } catch {
    // An empty body is a plain heartbeat.
  }

  const visitor = await visitorId("online");
  if (!consumeRateLimit(`online:${visitor}`, 30, 60_000).allowed) {
    return Response.json({ count: onlineCount() }, { status: 429, headers: NO_STORE });
  }

  return Response.json({ count: markOnline(visitor, leaving) }, { headers: NO_STORE });
}
