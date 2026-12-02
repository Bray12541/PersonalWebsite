import { LogOut, MonitorSmartphone } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { EmailForm } from "@/components/admin/EmailForm";
import { PageHeader } from "@/components/admin/PageHeader";
import { PasswordForm } from "@/components/admin/PasswordForm";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireOwner } from "@/lib/auth/session";
import { describeUserAgent, formatDateTime } from "@/lib/format";
import { getOwnerSessions } from "@/lib/sessions";

import { signOutOtherSessionsAction } from "./actions";

export const metadata: Metadata = { title: "Account" };

export default async function AdminAccountPage() {
  const { owner, session } = await requireOwner();
  const sessions = await getOwnerSessions(owner.id);

  if (!session) redirect("/admin/login");

  return (
    <>
      <PageHeader
        eyebrow="Security"
        title="Account"
        description="One owner account. Sessions live in PostgreSQL and expire after seven days."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:items-start">
        <div className="space-y-4">
          <EmailForm email={owner.email} />
          <PasswordForm />
        </div>

        <section className="panel p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
              <MonitorSmartphone className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-[14px] font-semibold text-white">
                Active sessions
              </h2>
              <p className="mt-0.5 text-[11px] leading-relaxed text-white/35">
                {sessions.length} {sessions.length === 1 ? "session" : "sessions"} ·
                hashed tokens only
              </p>
            </div>
          </div>

          <ul className="mt-4 divide-y divide-white/[0.06]">
            {sessions.map((entry) => {
              const current = entry.id === session.id;

              return (
                <li key={entry.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[12px] text-white/75">
                      {describeUserAgent(entry.userAgent)}
                    </p>
                    {current ? (
                      <span className="rounded-full border border-emerald-400/20 bg-emerald-500/[0.08] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-300">
                        This device
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-white/35">
                    Started {formatDateTime(entry.createdAt)} · expires{" "}
                    {formatDateTime(entry.expiresAt)}
                  </p>
                </li>
              );
            })}
          </ul>

          <form action={signOutOtherSessionsAction} className="mt-4">
            <SubmitButton
              variant="secondary"
              size="sm"
              pendingText="Signing out"
              disabled={sessions.length <= 1}
              className="w-full"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out other sessions
            </SubmitButton>
          </form>
        </section>
      </div>
    </>
  );
}
