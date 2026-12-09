import type { Metadata } from "next";
import Link from "next/link";

import { moderateGuestbookEntryAction } from "@/app/guestbook/moderate/[id]/actions";
import { SoftText, ThemeText } from "@/components/public/ThemeText";
import { TerminalPage } from "@/components/public/TerminalPage";
import { SubmitButton } from "@/components/ui/submit-button";
import { moderationTokenMatches } from "@/lib/guestbook-moderation";
import { getGuestbookEntryForModeration } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Moderate guestbook message",
  robots: { index: false, follow: false },
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[]; done?: string | string[] }>;
};

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

const DONE_TEXT: Record<string, string> = {
  hide: "Hidden. It's no longer on your profile.",
  show: "Visible again on your profile.",
};

function Notice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <TerminalPage>
      <p className="term-prompt">
        <ThemeText hacker="personal@localhost:~$ ./guestbook --moderate" bunny="💌 Guestbook" />
      </p>
      <h1 className="terminal-title mt-4 text-[26px] font-bold leading-tight sm:text-[32px]">
        <SoftText text={title} />
        <span aria-hidden="true" className="terminal-caret ml-2" />
      </h1>
      <div className="mt-4 text-[12px] leading-[1.9] text-[color:var(--term-body)]">
        {children}
      </div>
      <Link href="/" className="term-button mt-8">
        <span aria-hidden="true" className="t-hacker">&gt;</span>
        <ThemeText hacker="back_to_profile" bunny="Take me home" />
      </Link>
    </TerminalPage>
  );
}

export default async function ModerateGuestbookPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const token = first(query.t);
  const done = first(query.done);

  if (done === "delete") {
    return (
      <Notice title="deleted">The message is gone from your guestbook for good.</Notice>
    );
  }

  const entry = await getGuestbookEntryForModeration(id);
  if (!entry || !moderationTokenMatches(token, entry.moderationTokenHash)) {
    return (
      <Notice title="link_invalid">
        This message was already deleted, or the link isn&apos;t valid. You can
        still manage every message in the Personal Control app.
      </Notice>
    );
  }

  const status = entry.approved ? "visible" : "hidden";

  return (
    <TerminalPage>
      <p className="term-prompt">personal@localhost:~$ ./guestbook --moderate</p>
      <h1 className="terminal-title mt-4 text-[26px] font-bold leading-tight sm:text-[32px]">
        moderate
        <span aria-hidden="true" className="terminal-caret ml-2" />
      </h1>

      <div className="dashboard-card mt-6 p-5 text-left">
        <div className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[color:var(--term-muted)]">
          <span>
            {entry.createdAt.toLocaleString("en-US", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </span>
          <span
            className={
              entry.approved
                ? "text-[color:var(--term-accent)]"
                : "text-[color:var(--term-faint)]"
            }
          >
            {status}
          </span>
        </div>
        <p className="mt-3 text-[13px] font-semibold text-[color:var(--term-bright)]">
          {entry.name}
        </p>
        <p className="mt-1.5 whitespace-pre-wrap break-words text-[12px] leading-[1.8] text-[color:var(--term-body)]">
          {entry.message}
        </p>
      </div>

      {DONE_TEXT[done] ? (
        <p role="status" className="mt-4 text-[12px] text-[color:var(--term-accent)]">
          {DONE_TEXT[done]}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <form action={moderateGuestbookEntryAction}>
          <input type="hidden" name="id" value={entry.id} />
          <input type="hidden" name="token" value={token} />
          <input
            type="hidden"
            name="action"
            value={entry.approved ? "hide" : "show"}
          />
          <SubmitButton
            variant="secondary"
            size="md"
            pendingText={entry.approved ? "Hiding" : "Showing"}
          >
            {entry.approved ? "Hide from profile" : "Show on profile"}
          </SubmitButton>
        </form>
        <form action={moderateGuestbookEntryAction}>
          <input type="hidden" name="id" value={entry.id} />
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="action" value="delete" />
          <SubmitButton variant="danger" size="md" pendingText="Deleting">
            Delete forever
          </SubmitButton>
        </form>
      </div>
    </TerminalPage>
  );
}
