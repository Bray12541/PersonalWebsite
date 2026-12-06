import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

import { requireOwner } from "@/lib/auth/session";
import { consumeConnectTicket } from "@/lib/connect-ticket";
import {
  DISCORD_AUTHORIZE_URL,
  DISCORD_STATE_COOKIE,
  discordConfig,
  redirectTo,
  redirectUriFor,
} from "@/lib/discord";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Started from Personal Control (one-time ticket) or from the signed-in admin.
  const ticket = new URL(request.url).searchParams.get("ticket");
  if (ticket) {
    if (!consumeConnectTicket("discord", ticket)) {
      return redirectTo("/connect/done?service=discord&result=expired");
    }
  } else {
    await requireOwner();
  }

  const { clientId, configured } = discordConfig();
  if (!configured) {
    return redirectTo("/connect/done?service=discord&result=error");
  }

  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();

  cookieStore.set(DISCORD_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin/discord",
    maxAge: 600,
  });

  const authorize = new URL(DISCORD_AUTHORIZE_URL);
  authorize.searchParams.set("client_id", clientId);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("redirect_uri", redirectUriFor(request));
  authorize.searchParams.set("scope", "identify");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "consent");

  return Response.redirect(authorize, 302);
}
