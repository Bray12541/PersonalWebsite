"use client";

import { RotateCcw } from "lucide-react";

import { ThemeText } from "@/components/public/ThemeText";
import { TerminalPage } from "@/components/public/TerminalPage";

export default function PublicError({ reset }: { reset: () => void }) {
  return (
    <TerminalPage>
      <p className="term-prompt">
        <ThemeText hacker="personal@localhost:~$ tail -f /var/log/profile" bunny="🐾 oops" />
      </p>
      <h1 className="terminal-title mt-4 text-[30px] font-bold leading-tight sm:text-[38px]">
        <ThemeText hacker="unhandled_exception" bunny="🐰 Something tripped over" />
        <span aria-hidden="true" className="terminal-caret ml-2" />
      </h1>
      <p className="mt-4 text-[12px] leading-[1.9] text-[color:var(--term-body)]">
        Something went wrong loading this page. Try again in a moment.
      </p>
      <button type="button" onClick={reset} className="term-button mt-8">
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
        <ThemeText hacker="retry" bunny="Try again" />
      </button>
    </TerminalPage>
  );
}
