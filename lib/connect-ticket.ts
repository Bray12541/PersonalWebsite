import "server-only";

import { randomBytes } from "node:crypto";

// One-time links that let the Personal Control app start the Spotify or
// Discord sign-in in a browser without an admin session. The app asks
// /api/control/admin for a ticket; /admin/<service>/start consumes it. A
// ticket works once and only for 10 minutes. Kept on globalThis because
// route handlers can load separate copies of this module.

const TTL_MS = 10 * 60_000;
type Service = "spotify" | "discord";
type Store = Map<string, { service: Service; expires: number }>;

const store: Store = ((globalThis as { __connectTickets?: Store }).__connectTickets ??= new Map());

export function createConnectTicket(service: Service) {
  const now = Date.now();
  for (const [key, value] of store) if (value.expires < now) store.delete(key);
  const ticket = randomBytes(24).toString("base64url");
  store.set(ticket, { service, expires: now + TTL_MS });
  return ticket;
}

/** True once for a valid, unexpired ticket for this service. */
export function consumeConnectTicket(service: Service, ticket: string | null) {
  if (!ticket) return false;
  const entry = store.get(ticket);
  store.delete(ticket);
  return Boolean(entry && entry.service === service && entry.expires >= Date.now());
}
