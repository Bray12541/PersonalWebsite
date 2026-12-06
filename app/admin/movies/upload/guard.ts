import "server-only";

import { getSession } from "@/lib/auth/session";

/**
 * Upload endpoints are plain route handlers (bodies are too big for Server
 * Actions), so they check the owner session and same-origin themselves.
 */
export async function guardUpload(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    const host =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host");
    let sameOrigin = false;
    try {
      sameOrigin = Boolean(host) && new URL(origin).host === host;
    } catch {
      sameOrigin = false;
    }
    if (!sameOrigin) {
      return {
        error: Response.json({ error: "Bad origin" }, { status: 403 }),
        owner: null,
      } as const;
    }
  }

  const session = await getSession();
  if (!session) {
    return {
      error: Response.json({ error: "Sign in again" }, { status: 401 }),
      owner: null,
    } as const;
  }
  return { error: null, owner: session.owner } as const;
}
