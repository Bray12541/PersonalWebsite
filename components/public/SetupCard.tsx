/* eslint-disable @next/next/no-img-element */

import { Monitor } from "lucide-react";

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

        <div className="term-media relative h-[112px] w-[42%] min-w-[112px] shrink-0 overflow-hidden">
          <img
            src={image}
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#010402]/70 via-transparent to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(to_bottom,rgba(0,0,0,0.22)_0,rgba(0,0,0,0.22)_1px,transparent_1px,transparent_3px)]" />
        </div>
      </div>
    </section>
  );
}
