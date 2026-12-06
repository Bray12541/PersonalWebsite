import {
  Check,
  EyeOff,
  MessageSquareQuote,
  Trash2,
} from "lucide-react";
import type { Metadata } from "next";

import {
  approveGuestbookEntryAction,
  deleteGuestbookEntryAction,
  hideGuestbookEntryAction,
} from "@/app/admin/(dashboard)/guestbook/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { MissingProfile } from "@/components/admin/MissingProfile";
import { PageHeader } from "@/components/admin/PageHeader";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireOwner } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { aiModerationConfigured } from "@/lib/guestbook-ai";
import { guestbookWebhookConfigured } from "@/lib/guestbook-moderation";
import { getOwnerProfile } from "@/lib/profile";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Guestbook" };

function initialFor(name: string) {
  return Array.from(name.trim())[0]?.toUpperCase() || "?";
}

export default async function AdminGuestbookPage() {
  const { owner } = await requireOwner();
  const profile = await getOwnerProfile(owner.id);

  if (!profile) {
    return (
      <>
        <PageHeader
          eyebrow="Content"
          title="Guestbook"
          description="Existing guestbook notes retained for owner review."
        />
        <MissingProfile />
      </>
    );
  }

  const entries = profile.guestbookEntries;
  const pending = entries.filter((entry) => !entry.approved).length;

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Guestbook"
        description={`${pending} pending · ${entries.length - pending} published. Clean messages are published automatically; anything the filter flags waits here for your approval.`}
      />

      <p className="mb-2 flex items-center gap-2 text-[12px] text-white/45">
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            aiModerationConfigured()
              ? "bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153)]"
              : "bg-white/20",
          )}
        />
        {aiModerationConfigured()
          ? "AI check is on: every message is also reviewed by Claude before it is published."
          : "AI check is off (built-in filter only). Set ANTHROPIC_API_KEY in .env and restart the site to turn it on."}
      </p>

      <p className="mb-5 flex items-center gap-2 text-[12px] text-white/45">
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            guestbookWebhookConfigured()
              ? "bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153)]"
              : "bg-white/20",
          )}
        />
        {guestbookWebhookConfigured()
          ? "Discord alerts are on: each new message is posted to your webhook with a hide/delete link."
          : "Discord alerts are off. Set GUESTBOOK_WEBHOOK_URL in .env and restart the site to turn them on."}
      </p>

      {entries.length > 0 ? (
        <div className="space-y-3">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className={cn(
                "panel p-5",
                !entry.approved && "border-amber-300/15 bg-amber-300/[0.02]",
              )}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] font-mono text-[10px] text-white/45"
                  aria-hidden="true"
                >
                  {initialFor(entry.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-white/80">
                    {entry.name}
                  </p>
                  <time
                    dateTime={entry.createdAt.toISOString()}
                    className="mt-0.5 block font-mono text-[9px] text-white/25"
                  >
                    {formatDate(entry.createdAt)}
                  </time>
                </div>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em]",
                    entry.approved
                      ? "border-emerald-400/20 bg-emerald-500/[0.08] text-emerald-300"
                      : "border-amber-300/20 bg-amber-300/[0.06] text-amber-200",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-1 w-1 rounded-full",
                      entry.approved ? "bg-emerald-300" : "bg-amber-200",
                    )}
                  />
                  {entry.approved ? "Published" : "Pending"}
                </span>
              </div>

              <p className="mt-4 whitespace-pre-line break-words text-[13px] leading-relaxed text-white/60">
                {entry.message}
              </p>

              {!entry.approved && entry.heldReason ? (
                <p className="mt-2 font-mono text-[10px] text-amber-200/70">
                  Held for review: {entry.heldReason}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] pt-3">
                {entry.approved ? (
                  <form action={hideGuestbookEntryAction}>
                    <input type="hidden" name="id" value={entry.id} />
                    <SubmitButton
                      variant="ghost"
                      size="sm"
                      pendingText="Updating"
                      className="h-7 gap-1.5 px-2 text-[11px] text-white/40 hover:text-white/75"
                    >
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      Hide
                    </SubmitButton>
                  </form>
                ) : (
                  <form action={approveGuestbookEntryAction}>
                    <input type="hidden" name="id" value={entry.id} />
                    <SubmitButton
                      variant="ghost"
                      size="sm"
                      pendingText="Publishing"
                      className="h-7 gap-1.5 px-2 text-[11px] text-emerald-300/70 hover:text-emerald-200"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Publish
                    </SubmitButton>
                  </form>
                )}

                <form action={deleteGuestbookEntryAction}>
                  <input type="hidden" name="id" value={entry.id} />
                  <ConfirmSubmit
                    message={`Delete the note from ${entry.name}? This cannot be undone.`}
                    variant="ghost"
                    size="sm"
                    pendingText="Deleting"
                    className="h-7 gap-1.5 px-2 text-[11px] text-rose-300/60 hover:text-rose-200"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Delete
                  </ConfirmSubmit>
                </form>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
          <MessageSquareQuote className="h-5 w-5 text-white/20" aria-hidden="true" />
          <p className="text-[13px] text-white/45">No guestbook notes stored</p>
          <p className="max-w-xs text-[11px] leading-relaxed text-white/25">
            Existing notes will appear here for owner review. The public
            submission form is not currently enabled.
          </p>
        </div>
      )}
    </>
  );
}
