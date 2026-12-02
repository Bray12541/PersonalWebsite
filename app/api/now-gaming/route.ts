import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { getGameActivity } from "@/lib/game-activity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  // Detection is shared for a few seconds inside getGameActivity; this global
  // bucket only stops a runaway client from hammering the route.
  const limit = consumeRateLimit("now-gaming:global", 30_000, 10 * 60 * 1_000);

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

  const state = await getGameActivity();

  return Response.json(
    { ...state, serverNow: Date.now() },
    { headers: { "Cache-Control": "no-store, max-age=0, must-revalidate" } },
  );
}
