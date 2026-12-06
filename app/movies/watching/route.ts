import { headers } from "next/headers";

import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db";
import { describeUserAgent } from "@/lib/format";
import { sisUnlocked } from "@/lib/sis-movies";
import { clientIp, visitorId } from "@/lib/visitor";
import { recordWatching, stopWatching, watchingCounts } from "@/lib/watching";

// Live "watching now" counts for Movies & more. GET returns counts (Sis Movies
// only for visitors who unlocked it); POST is the player's heartbeat, which
// also feeds the owner's viewer log in Admin → Movies (lib/watching.ts).

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  return Response.json(watchingCounts(await sisUnlocked()), { headers: NO_STORE });
}

export async function POST(request: Request) {
  let body: { id?: unknown; playing?: unknown; time?: unknown; duration?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }

  const id = typeof body.id === "string" ? body.id : "";
  if (!/^[a-z0-9]{10,40}$/i.test(id)) {
    return Response.json({ ok: false }, { status: 400, headers: NO_STORE });
  }

  const viewer = await visitorId("watching");
  if (!consumeRateLimit(`watching:${viewer}`, 40, 60_000).allowed) {
    return Response.json({ ok: false }, { status: 429, headers: NO_STORE });
  }

  if (body.playing === false) {
    stopWatching(id, viewer, body.time);
    return Response.json({ ok: true }, { headers: NO_STORE });
  }

  const video = await db.video.findFirst({
    where: { id, visible: true, status: "ready" },
    select: { id: true, title: true, sisOnly: true },
  });
  if (!video || (video.sisOnly && !(await sisUnlocked()))) {
    return Response.json({ ok: false }, { status: 404, headers: NO_STORE });
  }

  const headerList = await headers();
  const country = headerList.get("cf-ipcountry");
  recordWatching(
    video,
    viewer,
    {
      ip: await clientIp(),
      country: country && /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null,
      device: describeUserAgent(headerList.get("user-agent")),
    },
    body.time,
    body.duration,
  );
  return Response.json({ ok: true }, { headers: NO_STORE });
}
