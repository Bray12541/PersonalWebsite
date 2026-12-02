import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { getNowPlaying } from "@/lib/spotify";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  // Answers are shared for a few seconds inside getNowPlaying, so this global
  // bucket only guards against a runaway client hammering the route.
  // 30k per 10 minutes is ~50 requests/second, or ~200 open tabs polling every 4s.
  const limit = consumeRateLimit("now-playing:global", 30_000, 10 * 60 * 1_000);

  if (!limit.allowed) {
    return Response.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  const state = await getNowPlaying();

  return Response.json({ ...state, serverNow: Date.now() }, {
    headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" },
  });
}
