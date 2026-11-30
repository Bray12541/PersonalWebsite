import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { getSystemUsage } from "@/lib/system";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  // The panel polls every 2.5s; 120 requests a minute leaves room for several
  // open tabs. A single process-wide bucket cannot be bypassed with a spoofed
  // forwarding header, and the 2.5s sample cache bounds GPU work anyway.
  const limit = consumeRateLimit("system:global", 1_200, 10 * 60 * 1_000);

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
