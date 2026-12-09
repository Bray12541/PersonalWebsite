import { MessageSquarePlus, MessagesSquare } from "lucide-react";

import { GuestbookForm } from "@/components/public/GuestbookForm";
import { LikeButton } from "@/components/public/LikeButton";
import { getGuestbookEntries } from "@/lib/profile";
import { SoftText, ThemeText } from "@/components/public/ThemeText";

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
      className={`dashboard-card motion-lift scroll-reveal flex flex-col overflow-hidden p-5 sm:p-6 ${
        entries.length > 0 ? "min-h-[420px]" : ""
      }`}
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
              <ThemeText hacker="guestbook" bunny="💌 Guestbook" />
            </h2>
            <p className="term-label mt-1"><ThemeText hacker="// say_hi" bunny="say hi, leave a note!" /></p>
          </div>
        </div>
        <span className="font-mono text-[10px] text-[color:var(--term-muted)]">
          {entries.length} {entries.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      <div className="mt-4">
        <GuestbookForm />
      </div>

      <div className="term-scroll mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto border-t border-[color:var(--term-line-soft)] pt-3">
        {entries.length > 0 ? (
          <ul className="max-h-[360px] space-y-3">
            {entries.map((entry) => (
              <li key={entry.id} className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-baseline gap-2 font-mono text-[10px]">
                    <span className="term-accent truncate font-semibold">
                      {entry.name}
                    </span>
                    <span className="shrink-0 text-[color:var(--term-muted)]">
                      <SoftText text={timeAgo(now - entry.createdAt.getTime())} />
                    </span>
                  </p>
                  <LikeButton
                    targetType="guestbook"
                    targetId={entry.id}
                    initialCount={entry.likes}
                  />
                </div>
                <p className="mt-0.5 whitespace-pre-line text-[12px] leading-relaxed text-[color:var(--term-body)] [overflow-wrap:anywhere]">
                  {entry.message}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
        {entries.length > 0 && entries.length < 6 ? (
          // Fills the spare room when the card is stretched beside a taller
          // column; collapses to nothing when there is none.
          <div aria-hidden="true" className="guestbook-filler">
            <span className="guestbook-filler-bunny">🐰</span>
            <span>
              <ThemeText hacker="// waiting_for_more_messages" bunny="room for your note too!" />
            </span>
          </div>
        ) : null}
        {entries.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-6 text-center">
            <MessageSquarePlus
              className="h-5 w-5 text-[var(--accent)]/30"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <p className="mt-2 font-mono text-[11px] text-[color:var(--term-body)]">
              <ThemeText hacker="no_entries_yet" bunny="No notes yet" />
            </p>
            <p className="mt-1 max-w-[34ch] text-[11px] leading-relaxed text-[color:var(--term-muted)]">
              Be the first to sign. Say hi, drop a song rec, or leave a note for
              the next visitor.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
