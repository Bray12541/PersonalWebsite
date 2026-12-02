import { MessagesSquare } from "lucide-react";

import { GuestbookForm } from "@/components/public/GuestbookForm";
import { getGuestbookEntries } from "@/lib/profile";

function timeAgo(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just_now";
  if (minutes < 60) return `${minutes}m_ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h_ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d_ago`;
  return `${Math.floor(days / 30)}mo_ago`;
}

export async function Guestbook() {
  const entries = await getGuestbookEntries(30);
  const now = Date.now();

  return (
    <section
      id="guestbook"
      className="dashboard-card motion-lift scroll-reveal flex min-h-[420px] flex-col overflow-hidden p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <MessagesSquare className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              guestbook
            </h2>
            <p className="term-label mt-1">{"// say_hi"}</p>
          </div>
        </div>
        <span className="font-mono text-[10px] text-[color:var(--term-muted)]">
          {entries.length} {entries.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      <div className="mt-4">
        <GuestbookForm />
      </div>

      <div className="term-scroll mt-4 min-h-0 flex-1 overflow-y-auto border-t border-[color:var(--term-line-soft)] pt-3">
        {entries.length > 0 ? (
          <ul className="max-h-[360px] space-y-3">
            {entries.map((entry) => (
              <li key={entry.id} className="min-w-0">
                <p className="flex items-baseline gap-2 font-mono text-[10px]">
                  <span className="term-accent truncate font-semibold">
                    {entry.name}
                  </span>
                  <span className="shrink-0 text-[color:var(--term-muted)]">
                    {timeAgo(now - entry.createdAt.getTime())}
                  </span>
                </p>
                <p className="mt-0.5 whitespace-pre-line text-[12px] leading-relaxed text-[color:var(--term-body)] [overflow-wrap:anywhere]">
                  {entry.message}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center font-mono text-[10px] text-[color:var(--term-muted)]">
            no_entries_yet — be the first
          </p>
        )}
      </div>
    </section>
  );
}
