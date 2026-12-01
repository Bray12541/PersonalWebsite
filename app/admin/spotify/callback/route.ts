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

  function fail(reason: "error" | "state" | "denied") {
    return redirectTo(`/admin/profile?spotify=${reason}`);
  }

  if (oauthError) return fail(oauthError === "access_denied" ? "denied" : "error");
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail("state");
  }

  if (!spotifyConfig().configured) return fail("error");

  try {
    const { ok, body } = await requestSpotifyToken({
      grant_type: "authorization_code",
      code,
      redirect_uri: spotifyRedirectUriFor(request),
    });

    if (!ok || !body.refresh_token) return fail("error");

    const profile = await db.profile.findUnique({
      where: { ownerId: owner.id },
      select: { id: true },
    });

    if (!profile) return fail("error");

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
    return fail("error");
  }
}
