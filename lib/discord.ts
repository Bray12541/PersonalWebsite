import "server-only";

export const DISCORD_AUTHORIZE_URL = "https://discord.com/api/oauth2/authorize";
export const DISCORD_STATE_COOKIE = "personal_discord_state";
export const DISCORD_TOKEN_URL = "https://discord.com/api/oauth2/token";
export const DISCORD_USER_URL = "https://discord.com/api/users/@me";

const DISCORD_API = "https://discord.com/api";

function readEnv(value: string | undefined) {
  return value?.trim() ?? "";
}

export function discordConfig() {
  const clientId = readEnv(process.env.DISCORD_CLIENT_ID);
  const clientSecret = readEnv(process.env.DISCORD_CLIENT_SECRET);
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export function appOrigin() {
  const raw = readEnv(process.env.APP_URL);
  if (!raw) return null;

  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * The redirect URL we show in the setup card. It is derived from APP_URL only,
 * so the value registered in the Discord portal never depends on which host a
 * browser happened to use for the admin request.
 */
export function configuredRedirectUri() {
  const origin = appOrigin();
  return origin ? `${origin}/admin/discord/callback` : null;
}

/**
 * The origin the browser actually used. Route handlers must not rely on
 * `request.url` for this: a dev server or proxy can rewrite the internal URL
 * (for example to localhost), and redirecting there would lose the
 * host-scoped session cookie.
 */
export function browserOrigin(request: Request) {
  const requestUrl = new URL(request.url);
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || request.headers.get("host") || requestUrl.host;
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol =
    forwardedProtocol === "https" || forwardedProtocol === "http"
      ? forwardedProtocol
      : requestUrl.protocol.replace(":", "");

  return `${protocol}://${host}`;
}

/**
 * The redirect URL used for this request. Prefer APP_URL's origin when the
 * browser reached us on the same host (keeps scheme/proxy corrections), and
 * fall back to the browser origin when APP_URL is unset or points elsewhere.
 */
export function requestOrigin(request: Request) {
  const currentOrigin = browserOrigin(request);
  const configured = appOrigin();
  if (!configured) return currentOrigin;

  try {
    if (new URL(configured).host === new URL(currentOrigin).host) {
      return configured;
    }
  } catch {
    return currentOrigin;
  }

  return currentOrigin;
}

/**
 * A same-site redirect with a relative Location header. Absolute redirects can
 * silently move the browser to a different host, which drops the session
 * cookie (127.0.0.1 and localhost are different origins).
 */
export function redirectTo(path: string, status: 303 | 307 = 303) {
  return new Response(null, {
    status,
    headers: {
      Location: path,
      "Cache-Control": "no-store",
    },
  });
}

export function redirectUriFor(request: Request) {
  return `${requestOrigin(request)}/admin/discord/callback`;
}

export async function requestDiscord(path: string, init: RequestInit = {}) {
  const url = path.startsWith("http") ? path : `${DISCORD_API}${path}`;
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error(
      `Discord rejected ${url} with ${response.status} ${body.slice(0, 300)}`,
    );
  }

  return response;
}

type DiscordUser = {
  id?: string;
  username?: string;
  global_name?: string | null;
  avatar?: string | null;
  banner?: string | null;
};

function hashExtension(hash: string) {
  return hash.startsWith("a_") ? "gif" : "png";
}

export function discordAvatarUrl(user: DiscordUser) {
  if (!user.id || !user.avatar) return null;
  return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${hashExtension(
    user.avatar,
  )}?size=512`;
}

export function discordBannerUrl(user: DiscordUser) {
  if (!user.id || !user.banner) return null;
  return `https://cdn.discordapp.com/banners/${user.id}/${user.banner}.${hashExtension(
    user.banner,
  )}?size=1024`;
}

