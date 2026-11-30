import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

function destinationFor(url: string, platform: string) {
  const trimmed = url.trim();

  if (platform === "email") {
    return /^mailto:/i.test(trimmed) ? trimmed : `mailto:${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  if (!id || id.length > 64) {
    return new Response("Not found", { status: 404 });
  }

  const link = await db.socialLink.findFirst({
    where: { id, visible: true },
    select: { id: true, url: true, platform: true },
  });

  if (!link) {
    return new Response("Not found", { status: 404 });
  }

  const target = destinationFor(link.url, link.platform);
  if (!target) {
    return new Response("Not found", { status: 404 });
  }

  await db.socialLink.update({
    where: { id: link.id },
    data: { clicks: { increment: 1 } },
  });

  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
