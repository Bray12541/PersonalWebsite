import { db } from "@/lib/db";
import { visitorId } from "@/lib/visitor";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const profile = await db.profile.findFirst({
    select: { id: true },
  });

  if (!profile) {
    return Response.json({ ok: false }, { status: 404 });
  }

  // One row per visitor per day feeds "visitors this week". The visitor is a
  // salted hash, never the IP itself.
  const day = new Date().toISOString().slice(0, 10);
  await Promise.all([
    db.profile.update({
      where: { id: profile.id },
      data: { views: { increment: 1 } },
    }),
    db.visit.createMany({
      data: [{ day, visitor: await visitorId("visit"), country: countryOf(request) }],
      skipDuplicates: true,
    }),
  ]);

  // Keep a rolling window; older days are never read.
  if (Math.random() < 0.02) {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    void db.visit.deleteMany({ where: { day: { lt: cutoff } } }).catch(() => {});
  }

  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Cloudflare's two-letter country for the visitor; XX/T1 (unknown, Tor) are skipped. */
function countryOf(request: Request) {
  const code = request.headers.get("cf-ipcountry")?.trim().toUpperCase() ?? "";
  return /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1" ? code : null;
}
