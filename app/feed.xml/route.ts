import { appOrigin } from "@/lib/discord";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

function escape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** RSS for the owner's status posts. */
export async function GET(request: Request) {
  const origin = appOrigin() ?? new URL(request.url).origin;
  const [profile, posts] = await Promise.all([
    db.profile.findFirst({ orderBy: { createdAt: "asc" }, select: { displayName: true } }),
    db.post.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, body: true, createdAt: true },
    }),
  ]);
  const name = profile?.displayName ?? "Personal";

  const items = posts
    .map((post) => {
      const title = post.body.split(/\r?\n/)[0]!.slice(0, 80);
      return [
        "    <item>",
        `      <title>${escape(title)}</title>`,
        `      <description>${escape(post.body)}</description>`,
        `      <link>${escape(`${origin}/#log`)}</link>`,
        `      <guid isPermaLink="false">${escape(post.id)}</guid>`,
        `      <pubDate>${post.createdAt.toUTCString()}</pubDate>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escape(`${name} · log`)}</title>
    <link>${escape(origin)}</link>
    <description>${escape(`Status updates from ${name}`)}</description>
    <atom:link href="${escape(`${origin}/feed.xml`)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
