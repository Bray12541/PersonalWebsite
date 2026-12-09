/* eslint-disable @next/next/no-img-element */

import { Maximize2, Monitor, X } from "lucide-react";

import { safeImage } from "@/lib/image-source";
import { parseSetup } from "@/lib/profile-format";
import type { PublicProfile } from "@/lib/profile";
import { getSystemUsage } from "@/lib/system";
import { ThemeText } from "@/components/public/ThemeText";

/** "NVIDIA GeForce RTX 4060" + 8188 MB → "NVIDIA GeForce RTX 4060 8GB". */
function gpuLabel(name: string, memoryMb: number | null) {
  const memory = memoryMb && memoryMb > 0 ? ` ${Math.round(memoryMb / 1024)}GB` : "";
  return `${name}${memory}`;
}

export async function SetupCard({ profile }: { profile: PublicProfile }) {
  // The GPU line follows the card the PC actually has, so an upgrade shows
  // up without editing the text in the app.
  const usage = await getSystemUsage().catch(() => null);
  const detectedGpu = usage?.gpuName ? gpuLabel(usage.gpuName, usage.gpuMemoryTotalMb) : null;
  const rows = parseSetup(profile.setupDetails).map((row) =>
    detectedGpu && /^(gpu|graphics( card)?)$/i.test(row.label) ? { ...row, value: detectedGpu } : row,
  );
  const image = safeImage(profile.setupImageUrl, "/setup-pc.jpg");

  return (
    <section
      id="setup"
      className="dashboard-card motion-lift flex min-h-[180px] flex-col overflow-hidden p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <Monitor className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="my_setup" bunny="🖥️ My setup" />
            </h2>
            <p className="term-label mt-1"><ThemeText hacker="// daily_driver" bunny="where the bunny games" /></p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-1 gap-4">
        <dl className="grid min-w-0 flex-1 grid-cols-[minmax(0,auto)_minmax(0,1fr)] content-center gap-x-3 gap-y-2.5">
          {rows.length > 0 ? (
            rows.map((row) => (
              <div key={row.id} className="contents">
                {row.label ? (
                  <dt className="min-w-0 truncate font-mono text-[9px] uppercase tracking-[0.12em] text-[color:var(--term-muted)]">
                    {row.label}
                    <span aria-hidden="true" className="text-[var(--accent)]/60">
                      :
                    </span>
                  </dt>
                ) : (
                  <span aria-hidden="true" />
                )}
                <dd className="min-w-0 text-[11px] leading-snug text-[color:var(--term-body)] [overflow-wrap:anywhere]">
                  {row.value}
                </dd>
              </div>
            ))
          ) : (
            <p className="font-mono text-[10px] text-[color:var(--term-muted)]">
              setup.txt is empty
            </p>
          )}
        </dl>

        <button
          type="button"
          popoverTarget="setup-photo"
          aria-label="View my setup photo bigger"
          className="setup-photo term-media group relative h-[112px] w-[42%] min-w-[112px] shrink-0 cursor-zoom-in overflow-hidden p-0"
        >
          <img
            src={image}
            alt=""
            className="h-full w-full object-cover object-center transition duration-300 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#010402]/70 via-transparent to-transparent" />
          <div className="t-hacker pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(to_bottom,rgba(0,0,0,0.22)_0,rgba(0,0,0,0.22)_1px,transparent_1px,transparent_3px)]" />
          <span
            aria-hidden="true"
            className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white opacity-80 transition group-hover:opacity-100"
          >
            <Maximize2 className="h-3 w-3" />
          </span>
        </button>
      </div>

      {/* Bigger view: a popover, so it works without JavaScript like the photo wall. */}
      <div
        id="setup-photo"
        popover="auto"
        role="dialog"
        aria-modal="true"
        aria-label="My setup photo"
        className="photo-lightbox"
      >
        <button
          type="button"
          tabIndex={-1}
          popoverTarget="setup-photo"
          popoverTargetAction="hide"
          aria-label="Close photo"
          className="absolute inset-0 z-0 cursor-default"
        />
        <figure className="photo-lightbox-frame relative z-10 flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-4 border-b border-[color:var(--term-line-soft)] px-4 py-2.5 sm:px-5">
            <p className="truncate font-mono text-[12px] font-medium text-[color:var(--term-bright)]">
              <ThemeText hacker="setup.jpg" bunny="🖥️ My setup" />
            </p>
            <button
              type="button"
              autoFocus
              popoverTarget="setup-photo"
              popoverTargetAction="hide"
              aria-label="Close photo"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-[color:var(--term-line)] text-[color:var(--term-muted)] transition hover:bg-[color:var(--accent)]/10 hover:text-[color:var(--term-bright)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black/50 p-3 sm:p-4">
            <img
              src={image}
              alt={`${profile.displayName}'s desk setup`}
              loading="lazy"
              className="max-h-[78dvh] w-auto max-w-full rounded-[2px] object-contain"
            />
          </div>
        </figure>
      </div>
    </section>
  );
}
