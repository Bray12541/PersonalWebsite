import type { CSSProperties } from "react";

import { TerminalBackdrop } from "@/components/public/TerminalBackdrop";
import { TERMINAL_ACCENT } from "@/lib/theme";

export function TerminalPage({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="dashboard-shell relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 py-16 text-center"
      data-background="aurora"
      data-glow="on"
      style={{ "--accent": TERMINAL_ACCENT } as CSSProperties}
    >
      <TerminalBackdrop />
      <main className="motion-page relative z-10 w-full max-w-md">
        {children}
      </main>
    </div>
  );
}
