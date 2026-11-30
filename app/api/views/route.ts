import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  const profile = await db.profile.findFirst({
    select: { id: true },
  });

  if (!profile) {
    return Response.json({ ok: false }, { status: 404 });
  }

  await db.profile.update({
    where: { id: profile.id },
    data: { views: { increment: 1 } },
  });

  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
