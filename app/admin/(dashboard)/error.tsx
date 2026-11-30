"use client";

import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="panel mx-auto max-w-lg p-8 text-center">
      <p className="label-mono">Something went wrong</p>
      <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-white">
        The dashboard could not load
      </h2>
      <p className="mt-2 text-[12px] leading-relaxed text-white/35">
        The database may be unreachable, or the request failed mid-flight.
        Retrying is safe.
      </p>
      <Button onClick={reset} variant="secondary" size="sm" className="mt-6">
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}
