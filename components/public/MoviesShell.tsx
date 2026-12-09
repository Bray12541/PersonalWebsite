import { ArrowLeft, Clapperboard } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { TerminalBackdrop } from "@/components/public/TerminalBackdrop";
import { OnlineNow } from "@/components/public/OnlineNow";
import { ThemeText } from "@/components/public/ThemeText";
import { getPublicProfile } from "@/lib/profile";
import { parseDesign } from "@/lib/site-design";
import { isBackgroundId, safeAccent } from "@/lib/theme";

/** Shared frame for the Movies & more pages: same terminal look as the profile. */
export async function MoviesShell({
  prompt,
  backHref = "/",
  backLabel = "cd ~",
  children,
}: {
  prompt: string;
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
}) {
  const profile = await getPublicProfile();
  const accent = safeAccent(profile?.accentColor ?? "");
  const background =
    profile && isBackgroundId(profile.backgroundStyle)
      ? profile.backgroundStyle
      : "aurora";

  return (
    <div
      className="dashboard-shell relative isolate min-h-dvh overflow-x-clip"
      data-theme={parseDesign(profile?.design).theme}
      data-background={background}
      data-glow={profile?.glow === false ? "off" : "on"}
      style={{ "--accent": accent } as CSSProperties}
    >
      <TerminalBackdrop />
      <div className="relative z-10 mx-auto w-full max-w-[1400px] px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link href={backHref} className="term-button">
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            <ThemeText hacker={backLabel} bunny={backHref === "/" ? "Home" : "Back"} />
          </Link>
          <div className="flex min-w-0 items-center gap-3 font-mono text-[10px] tracking-[0.16em] text-[color:var(--term-muted)]">
            <OnlineNow />
            <p className="truncate">
              <ThemeText hacker={prompt} bunny="🐾 movie burrow" />
            </p>
          </div>
        </header>

        <div className="mt-6 flex items-center gap-3">
          <span className="term-card-icon">
            <Clapperboard className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <h1 className="term-heading text-[15px]">
            <span aria-hidden="true" className="term-accent">
              $
            </span>
            <ThemeText hacker="movies_&_more" bunny="🎬 Movies & more" />
          </h1>
        </div>

        <main className="mt-5">{children}</main>
      </div>
    </div>
  );
}
