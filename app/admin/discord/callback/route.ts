import { cookies } from "next/headers";

import { requireOwner } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  DISCORD_STATE_COOKIE,
  DISCORD_TOKEN_URL,
  DISCORD_USER_URL,
  discordAvatarUrl,
  discordBannerUrl,
  discordConfig,
  redirectTo,
  redirectUriFor,
  requestDiscord,
} from "@/lib/discord";

export const dynamic = "force-dynamic";

type DiscordUser = {
  id?: string;
  username?: string;
  global_name?: string | null;
  avatar?: string | null;
  banner?: string | null;
};

export async function GET(request: Request) {
  const { owner } = await requireOwner();

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(DISCORD_STATE_COOKIE)?.value;

  // Match the path used when the state cookie was set; `delete(name)` would
  // target `/` and leave this scoped cookie behind.
  cookieStore.set(DISCORD_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin/discord",
    maxAge: 0,
  });

  function fail(reason: "error" | "state" | "empty") {
    return redirectTo(`/admin/profile?discord=${reason}`);
  }

  if (oauthError) return fail("error");
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail("state");
  }

  const { clientId, clientSecret, configured } = discordConfig();
  if (!configured) return fail("error");

  try {
    const tokenResponse = await requestDiscord(DISCORD_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUriFor(request),
      }).toString(),
    });

    if (!tokenResponse.ok) return fail("error");

    const token = (await tokenResponse.json()) as {
      access_token?: string;
    };

    if (!token.access_token) return fail("error");

    const userResponse = await requestDiscord(DISCORD_USER_URL, {
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        Accept: "application/json",
      },
    });

    if (!userResponse.ok) return fail("error");

    const user = (await userResponse.json()) as DiscordUser;
    const avatarUrl = discordAvatarUrl(user);
    const bannerUrl = discordBannerUrl(user);

    if (!avatarUrl && !bannerUrl) return fail("empty");

    const profile = await db.profile.findUnique({
      where: { ownerId: owner.id },
      select: { id: true },
    });

    if (!profile) return fail("error");

    await db.profile.update({
      where: { id: profile.id },
      data: {
        ...(avatarUrl ? { avatarUrl } : {}),
        ...(bannerUrl ? { bannerUrl } : {}),
      },
    });

    return redirectTo("/admin/profile?discord=connected");
  } catch (error) {
    console.error("Discord callback failed", error);
    return fail("error");
  }
}
