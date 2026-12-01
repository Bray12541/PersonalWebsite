"use client";

import { RotateCcw } from "lucide-react";

import { TerminalPage } from "@/components/public/TerminalPage";

export default function PublicError({ reset }: { reset: () => void }) {
  return (
    <TerminalPage>
      <p className="term-prompt">
        personal@localhost:~$ tail -f /var/log/profile
      </p>
      <h1 className="terminal-title mt-4 text-[30px] font-bold leading-tight sm:text-[38px]">
        unhandled_exception
        <span aria-hidden="true" className="terminal-caret ml-2" />
      </h1>
      <p className="mt-4 text-[12px] leading-[1.9] text-[color:var(--term-body)]">
        The database did not answer in time. Try again in a moment.
      </p>
      <button type="button" onClick={reset} className="term-button mt-8">
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
        retry
      </button>
    </TerminalPage>
  );
}
