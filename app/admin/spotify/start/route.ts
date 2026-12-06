import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

import { requireOwner } from "@/lib/auth/session";
import { consumeConnectTicket } from "@/lib/connect-ticket";
import { redirectTo } from "@/lib/discord";
import {
  SPOTIFY_AUTHORIZE_URL,
  SPOTIFY_SCOPES,
  SPOTIFY_STATE_COOKIE,
  spotifyConfig,
  spotifyRedirectUriFor,
} from "@/lib/spotify";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Started from Personal Control (one-time ticket) or from the signed-in admin.
  const ticket = new URL(request.url).searchParams.get("ticket");
  if (ticket) {
    if (!consumeConnectTicket("spotify", ticket)) {
      return redirectTo("/connect/done?service=spotify&result=expired");
    }
  } else {
    await requireOwner();
  }

  const { clientId, configured } = spotifyConfig();
  if (!configured) {
    return redirectTo("/connect/done?service=spotify&result=error");
  }

  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();

  cookieStore.set(SPOTIFY_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin/spotify",
    maxAge: 600,
  });

  const authorize = new URL(SPOTIFY_AUTHORIZE_URL);
  authorize.searchParams.set("client_id", clientId);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("redirect_uri", spotifyRedirectUriFor(request));
  authorize.searchParams.set("scope", SPOTIFY_SCOPES);
  authorize.searchParams.set("state", state);

  return Response.redirect(authorize, 302);
}
