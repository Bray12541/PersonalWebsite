import "server-only";

// "Here now": how many people have the public site open. Each open tab sends
// a heartbeat (OnlineNow → /api/online) and a visitor counts as here for
// WINDOW_MS after their last one. Visitors are only the salted hashes from
// lib/visitor.ts, kept in memory, and public code only ever gets the count.

const WINDOW_MS = 45_000;
const MAX_VISITORS = 5_000;

const lastSeen = new Map<string, number>();

function prune(now: number) {
  for (const [visitor, at] of lastSeen) {
    if (now - at > WINDOW_MS) lastSeen.delete(visitor);
  }
}

/** Marks a visitor as here (or gone, when `leaving`) and returns the count. */
export function markOnline(visitor: string, leaving = false) {
  const now = Date.now();
  if (leaving) {
    lastSeen.delete(visitor);
  } else {
    // Delete first so the Map keeps the most recent visitors at the end.
    lastSeen.delete(visitor);
    lastSeen.set(visitor, now);
  }
  prune(now);
  while (lastSeen.size > MAX_VISITORS) {
    const oldest = lastSeen.keys().next().value;
    if (oldest === undefined) break;
    lastSeen.delete(oldest);
  }
  return lastSeen.size;
}

export function onlineCount() {
  prune(Date.now());
  return lastSeen.size;
}
