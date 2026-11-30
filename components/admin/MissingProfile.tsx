import { UserRound } from "lucide-react";

import { signOutAction } from "@/app/admin/actions";
import { SubmitButton } from "@/components/ui/submit-button";

export function MissingProfile() {
  return (
    <div className="panel flex flex-col items-center px-6 py-12 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/40">
        <UserRound className="h-4 w-4" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-display text-xl font-semibold tracking-tight text-white">
        This account has no profile
      </h2>
      <p className="mt-2 max-w-sm text-[12px] leading-relaxed text-white/35">
        Run <code className="font-mono text-white/55">bun run db:seed</code> to
        create the owner profile, or sign out and seed the database first.
      </p>
      <form action={signOutAction} className="mt-5">
        <SubmitButton variant="secondary" size="sm" pendingText="Signing out">
          Sign out
        </SubmitButton>
      </form>
    </div>
  );
}
