import { ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";

import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/admin");

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-16">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[#050508]" />
        <div className="grid-field absolute inset-0" />
        <div
          className="absolute left-1/2 top-1/2 h-[420px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[130px]"
          style={{ backgroundColor: "#8b5cf6", opacity: 0.16 }}
        />
      </div>

      <div className="motion-page relative w-full max-w-[420px]">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/35 transition hover:text-white/65"
        >
          <ArrowLeft className="h-3 w-3" aria-hidden="true" />
          Back to profile
        </Link>

        <div className="rounded-3xl border border-white/10 bg-[#0a0b11]/80 p-7 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
              <Lock className="h-4 w-4 text-white/60" aria-hidden="true" />
            </span>
            <span className="label-mono">Owner access</span>
          </div>

          <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight text-white sm:text-[28px]">
            Sign in to Personal
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-white/40">
            One account controls this profile. Sessions are stored server-side
            and expire after seven days.
          </p>

          <LoginForm />
        </div>

        <p className="mt-6 text-center font-mono text-[9px] uppercase tracking-[0.28em] text-white/30">
          Scrypt hashing · HttpOnly sessions
        </p>
      </div>
    </main>
  );
}
