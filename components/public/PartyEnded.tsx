import Link from "next/link";

import { ThemeText } from "@/components/public/ThemeText";
import { buttonVariants } from "@/components/ui/button";

/** Shown for a party link that no longer works. */
export function PartyEnded({ message }: { message: string }) {
  return (
    <div className="dashboard-card mx-auto flex max-w-xl flex-col items-center p-8 text-center">
      <p className="term-label">
        <ThemeText hacker="// watch_party: closed" bunny="🍿 Watch party" />
      </p>
      <p className="mt-2 text-[16px] font-semibold text-[color:var(--term-bright)]">{message}</p>
      <p className="mt-1 text-[12px] text-[color:var(--term-muted)]">
        Pick a movie and press Watch together to start a new one.
      </p>
      <Link href="/movies" className={`${buttonVariants({ variant: "accent", size: "sm" })} mt-5`}>
        Browse movies
      </Link>
    </div>
  );
}
