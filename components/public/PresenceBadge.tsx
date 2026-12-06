import { getPresence, lastSeenText } from "@/lib/presence";

/** "online" or "last_seen 2h_ago" in the hero bar. Server-rendered per visit. */
export async function PresenceBadge() {
  const presence = await getPresence();
  const text = lastSeenText(presence);
  if (!text) return null;
  const online = presence.status === "online" || presence.status === "custom";

  return (
    <span
      className={`flex items-center gap-1.5 ${
        online ? "text-[color:var(--term-accent)]" : "text-[color:var(--term-muted)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={online ? "terminal-led" : "terminal-led opacity-30 [animation:none]"}
      />
      {text}
    </span>
  );
}
