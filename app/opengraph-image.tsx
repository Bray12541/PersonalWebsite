/* eslint-disable @next/next/no-img-element */

import { ImageResponse } from "next/og";

import { getGameActivity } from "@/lib/game-activity";
import { getPresence, lastSeenText } from "@/lib/presence";
import { getPublicProfile } from "@/lib/profile";
import { getNowPlaying } from "@/lib/spotify";
import { safeAccent } from "@/lib/theme";
import { readUpload, UPLOAD_URL_PREFIX } from "@/lib/uploads";

// The link preview Discord, iMessage and others show for the home page. It is
// rendered per request so it shows what the owner is doing right now.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const alt = "Live profile card";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Satori can only draw PNG, JPEG and GIF. */
const DRAWABLE = /^image\/(png|jpe?g|gif)$/;

async function avatarDataUri(url: string | null | undefined) {
  const value = url?.trim();
  if (!value) return null;

  try {
    if (value.startsWith(UPLOAD_URL_PREFIX)) {
      const file = await readUpload(value.slice(UPLOAD_URL_PREFIX.length));
      if (!file || !DRAWABLE.test(file.contentType)) return null;
      return `data:${file.contentType};base64,${file.body.toString("base64")}`;
    }

    if (!/^https:\/\//i.test(value)) return null;
    const response = await fetch(value, { signal: AbortSignal.timeout(4_000) });
    const type = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (!response.ok || !DRAWABLE.test(type)) return null;
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length > 4 * 1024 * 1024) return null;
    return `data:${type};base64,${body.toString("base64")}`;
  } catch {
    return null;
  }
}

async function statusLines(spotifyConnected: boolean) {
  const lines: string[] = [];
  const [game, music, presence] = await Promise.all([
    getGameActivity().catch(() => null),
    spotifyConnected ? getNowPlaying().catch(() => null) : null,
    getPresence(),
  ]);

  if (music?.status === "playing" || music?.status === "desktop") {
    lines.push(`♫ ${music.track.title} — ${music.track.artist}`);
  }
  if (game?.status === "playing") lines.push(`▶ playing ${game.title}`);
  lines.push(lastSeenText(presence) ?? "online");
  return lines;
}

export default async function Image() {
  const profile = await getPublicProfile();
  const name = profile?.displayName ?? "Personal";
  const accent = safeAccent(profile?.accentColor);
  const [avatar, lines] = await Promise.all([
    avatarDataUri(profile?.avatarUrl),
    statusLines(Boolean(profile?.spotifyConnectedAt)),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#020604",
          color: "#d6ffe4",
          padding: 56,
          border: `2px solid ${accent}55`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 24, color: "#6f9c7f" }}>
          <div style={{ width: 14, height: 14, borderRadius: 999, background: "#ff5f57" }} />
          <div style={{ width: 14, height: 14, borderRadius: 999, background: "#febc2e" }} />
          <div style={{ width: 14, height: 14, borderRadius: 999, background: "#28c840" }} />
          <div style={{ marginLeft: 12 }}>personal@localhost:~$ ./profile</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 48, marginTop: 70 }}>
          {avatar ? (
            <img
              src={avatar}
              width={220}
              height={220}
              alt=""
              style={{
                borderRadius: 999,
                objectFit: "cover",
                border: `6px solid ${accent}`,
              }}
            />
          ) : (
            <div
              style={{
                width: 220,
                height: 220,
                borderRadius: 999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: accent,
                color: "#021008",
                fontSize: 110,
                fontWeight: 700,
              }}
            >
              {name.charAt(0).toUpperCase()}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <div style={{ fontSize: 30, color: accent }}>~ $ whoami</div>
            <div
              style={{
                fontSize: 96,
                fontWeight: 700,
                color: "#ffffff",
                lineHeight: 1.05,
                marginTop: 8,
              }}
            >
              {name.slice(0, 24)}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto" }}>
          {lines.map((line) => (
            <div key={line} style={{ display: "flex", fontSize: 32, color: "#a8d8b9" }}>
              <span style={{ color: accent, marginRight: 14 }}>&gt;</span>
              {line.slice(0, 60)}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
