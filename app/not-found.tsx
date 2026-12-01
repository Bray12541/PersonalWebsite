import Link from "next/link";

import { TerminalPage } from "@/components/public/TerminalPage";

export default function NotFound() {
  return (
    <TerminalPage>
      <p className="term-prompt">
        personal@localhost:~$ find /route
      </p>
      <h1 className="terminal-title mt-4 text-[30px] font-bold leading-tight sm:text-[38px]">
        error_404
        <span aria-hidden="true" className="terminal-caret ml-2" />
      </h1>
      <p className="mt-4 text-[12px] leading-[1.9] text-[color:var(--term-body)]">
        The link may be old, or the address may have a typo.
      </p>
      <Link href="/" className="term-button mt-8">
        <span aria-hidden="true">&gt;</span>
        back_to_profile
      </Link>
    </TerminalPage>
  );
}
