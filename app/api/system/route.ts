import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { getSystemUsage } from "@/lib/system";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function requestIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return request.headers.get("x-real-ip")?.trim() || "local";
}

export async function GET(request: Request) {
  // The panel polls every 2.5s; 120 requests a minute leaves room for several
  // open tabs while bounding how often a visitor can trigger a GPU probe.
  const limit = consumeRateLimit(
    `system:${requestIp(request)}`,
    1_200,
    10 * 60 * 1_000,
  );

  if (!limit.allowed) {
    return Response.json(
      { error: "Too many telemetry requests" },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSeconds),
        },
      },
    );
  }

  try {
    const usage = await getSystemUsage();

    return Response.json(usage, {
      headers: {
        "Cache-Control": "no-store, max-age=0, must-revalidate",
      },
    });
  } catch (error) {
    console.error("System usage unavailable", error);

    return Response.json(
      { error: "System telemetry is unavailable" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
