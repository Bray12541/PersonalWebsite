import { z } from "zod";

import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { maintenanceOn } from "@/components/public/MaintenancePage";
import { getPublicVideo } from "@/lib/profile";
import { visitorId } from "@/lib/visitor";
import { createParty, joinParty, partyAction, validPartyCode } from "@/lib/watch-party";

// Watch parties (lib/watch-party.ts). Public by design: guests are anonymous,
// rooms only hold public movies, and every guest call is rate limited.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const code = z.string().refine(validPartyCode);
const member = { code, memberId: z.string().regex(/^[a-f0-9]{12}$/), token: z.string().min(10).max(64) };

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), videoId: z.string().regex(/^[a-z0-9]{10,40}$/i), nickname: z.string().max(60) }),
  z.object({ action: z.literal("join"), code, nickname: z.string().max(60) }),
  z.object({
    action: z.literal("act"),
    ...member,
    op: z.discriminatedUnion("op", [
      z.object({ op: z.enum(["state", "play", "pause", "countdown", "wait", "back", "leave"]) }),
      z.object({ op: z.literal("seek"), position: z.number().finite().min(0) }),
      z.object({ op: z.enum(["pass", "remove"]), to: z.string().regex(/^[a-f0-9]{12}$/) }),
      z.object({ op: z.literal("allowPause"), on: z.boolean() }),
    ]),
  }),
]);

const reply = (body: object, status = 200) => Response.json(body, { status, headers: NO_STORE });

export async function POST(request: Request) {
  if (maintenanceOn()) return reply({ ok: false, error: "The site is in maintenance.", gone: true }, 503);
  let input: z.infer<typeof schema>;
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return reply({ ok: false, error: "That didn't look right." }, 400);
    input = parsed.data;
  } catch {
    return reply({ ok: false, error: "That didn't look right." }, 400);
  }

  const visitor = await visitorId("party");
  if (input.action === "create") {
    if (!consumeRateLimit(`party-create:${visitor}`, 4, 10 * 60_000).allowed) {
      return reply({ ok: false, error: "You've started a few parties already. Try again in a few minutes." }, 429);
    }
    const video = await getPublicVideo(input.videoId);
    if (!video) return reply({ ok: false, error: "That movie isn't available." }, 404);
    return reply(createParty(video, input.nickname, visitor));
  }

  if (input.action === "join") {
    if (!consumeRateLimit(`party-join:${visitor}`, 20, 10 * 60_000).allowed) {
      return reply({ ok: false, error: "Too many tries. Wait a few minutes." }, 429);
    }
    return reply(joinParty(input.code, input.nickname, visitor));
  }

  // About one check-in a second per open tab, plus a few button presses.
  const limit = input.op.op === "state" ? 150 : 40;
  if (!consumeRateLimit(`party-${input.op.op === "state" ? "poll" : "act"}:${input.memberId}`, limit, 60_000).allowed) {
    return reply({ ok: false, error: "Slow down a little." }, 429);
  }
  return reply(partyAction(input.code, input.memberId, input.token, input.op));
}
