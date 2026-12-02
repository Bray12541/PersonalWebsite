import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { redirectTo } from "@/lib/discord";
import {
  SPOTIFY_STATE_COOKIE,
  requestSpotifyToken,
  resetSpotifyCache,
  spotifyConfig,
  spotifyRedirectUriFor,
} from "@/lib/spotify";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { owner } = await requireOwner();

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(SPOTIFY_STATE_COOKIE)?.value;

  // Match the path used when the state cookie was set.
  cookieStore.set(SPOTIFY_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin/spotify",
    maxAge: 0,
  });

  function fail(reason: "error" | "state" | "denied", detail: string) {
    // Only codes and flags are logged, never the authorization code or tokens.
    console.warn(`Spotify connect failed (${reason}): ${detail}`);
    return redirectTo(`/admin/profile?spotify=${reason}`);
  }

  if (oauthError) {
    return fail(
      oauthError === "access_denied" ? "denied" : "error",
      `Spotify returned error=${oauthError.slice(0, 80)}`,
    );
  }
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail(
      "state",
      `code=${Boolean(code)} state=${Boolean(state)} cookie=${Boolean(expectedState)}`,
    );
  }

  if (!spotifyConfig().configured) return fail("error", "client id or secret missing");

  try {
    const { ok, status, body } = await requestSpotifyToken({
      grant_type: "authorization_code",
      code,
      redirect_uri: spotifyRedirectUriFor(request),
    });

    if (!ok) return fail("error", `token exchange failed with ${status} ${body.error ?? ""}`);
    if (!body.refresh_token) return fail("error", "token response had no refresh token");

    const profile = await db.profile.findUnique({
      where: { ownerId: owner.id },
      select: { id: true },
    });

    if (!profile) return fail("error", "no profile for this owner");

    await db.profile.update({
      where: { id: profile.id },
      data: {
        spotifyRefreshToken: body.refresh_token,
        spotifyConnectedAt: new Date(),
      },
    });

    resetSpotifyCache();
    revalidatePath("/");
    revalidatePath("/admin/profile");

    return redirectTo("/admin/profile?spotify=connected");
  } catch (error) {
    console.error("Spotify callback failed", error);
    return fail("error", "exception during token exchange");
  }
}
