import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";

// Visitors are only ever stored as a salted hash of their IP. The salt comes
// from VISITOR_SALT, or else from secrets the server already holds, so the
// hashes cannot be reversed with a simple IP lookup table.
const SALT =
  process.env.VISITOR_SALT?.trim() ||
  createHash("sha256")
    .update(
      `${process.env.DATABASE_URL ?? ""}|${process.env.DISCORD_CLIENT_SECRET ?? ""}|${
        process.env.SPOTIFY_CLIENT_SECRET ?? ""
      }`,
    )
    .digest("hex");

export async function clientIp() {
  const headerList = await headers();
  return (
    headerList.get("cf-connecting-ip") ??
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerList.get("x-real-ip") ??
    "unknown"
  );
}

/** A stable, anonymous id for the current visitor within one `scope`. */
export async function visitorId(scope: string) {
  const ip = await clientIp();
  return createHash("sha256")
    .update(`${SALT}|${scope}|${ip}`)
    .digest("hex")
    .slice(0, 32);
}
