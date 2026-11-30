import { ArrowUpRight, LogOut } from "lucide-react";
import Link from "next/link";

import { AdminNav } from "@/components/admin/AdminNav";
import { AdminPageTransition } from "@/components/admin/AdminPageTransition";
import { signOutAction } from "@/app/admin/actions";
import { SubmitButton } from "@/components/ui/submit-button";

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/admin"
      className="flex items-center gap-3"
      aria-label="Personal admin"
    >
      <span
        className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 font-display text-lg font-semibold text-white shadow-[0_10px_30px_-12px_rgba(139,92,246,0.9)]"
        style={{
          backgroundImage:
            "linear-gradient(135deg, #a78bfa 0%, #6d28d9 100%)",
        }}
      >
        P
      </span>
      <span className="leading-none">
        <span className="block font-display text-[15px] font-semibold tracking-tight text-white">
          Personal
        </span>
        {!compact ? (
          <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.3em] text-white/30">
            Admin
          </span>
        ) : null}
      </span>
    </Link>
  );
}

function SignOut() {
  return (
    <form action={signOutAction}>
      <SubmitButton
        variant="ghost"
        size="sm"
        pendingText="Signing out"
        className="h-9 w-full justify-start gap-3 px-3 text-[13px] text-white/40 hover:text-white/80"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Sign out
      </SubmitButton>
    </form>
  );
}

export function AdminShell({
  ownerEmail,
  children,
}: {
  ownerEmail: string;
  children: React.ReactNode;
}) {
  return (
    <div className="admin-backdrop min-h-dvh">
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[264px_minmax(0,1fr)]">
        <aside className="motion-nav sticky top-0 hidden h-dvh flex-col border-r border-white/[0.06] px-5 py-6 lg:flex">
          <Brand />

          <div className="mt-8">
            <AdminNav />
          </div>

          <div className="mt-auto">
            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-xl px-3 py-2.5 text-[12px] text-white/40 transition hover:bg-white/[0.03] hover:text-white/75"
            >
              View public profile
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <div className="mt-4 border-t border-white/[0.06] pt-4">
              <p className="px-3 font-mono text-[9px] uppercase tracking-[0.24em] text-white/25">
                Owner
              </p>
              <p className="mt-1 truncate px-3 text-[12px] text-white/55">
                {ownerEmail}
              </p>
              <div className="mt-2">
                <SignOut />
              </div>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="motion-header flex items-center justify-between border-b border-white/[0.06] px-5 py-4 lg:hidden">
            <Brand compact />
            <SignOut />
          </header>

          <div className="motion-nav border-b border-white/[0.06] px-4 py-2 lg:hidden">
            <AdminNav compact />
          </div>

          <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 lg:px-10 lg:py-12">
            <AdminPageTransition>{children}</AdminPageTransition>
          </div>
        </div>
      </div>
    </div>
  );
}
