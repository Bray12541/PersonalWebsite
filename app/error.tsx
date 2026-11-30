"use client";

import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function PublicError({ reset }: { reset: () => void }) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center">
      <div className="aurora-field aurora-drift absolute inset-0 opacity-40" />
      <div className="motion-page relative">
        <p className="label-mono">Temporary error</p>
        <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-white">
          This page could not load
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/45">
          The database did not answer in time. Try again in a moment.
        </p>
        <Button onClick={reset} variant="secondary" size="md" className="mt-7">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Try again
        </Button>
      </div>
    </main>
  );
}
