/* eslint-disable @next/next/no-img-element */

import { Monitor } from "lucide-react";

import { safeImage } from "@/lib/image-source";
import { parseSetup } from "@/lib/profile-format";
import type { PublicProfile } from "@/lib/profile";

export function SetupCard({ profile }: { profile: PublicProfile }) {
  const rows = parseSetup(profile.setupDetails);
  const image = safeImage(profile.setupImageUrl, "/setup-pc.jpg");

  return (
    <section
      id="setup"
      className="dashboard-card motion-lift flex min-h-[180px] flex-col overflow-hidden p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="dashboard-card-icon">
            <Monitor className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">
            My Setup
          </h2>
        </div>
        <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-white/25">
          Daily driver
        </span>
      </div>

      <div className="mt-4 flex flex-1 gap-4">
        <dl className="grid min-w-0 flex-1 grid-cols-[minmax(0,auto)_minmax(0,1fr)] content-center gap-x-3 gap-y-2.5">
          {rows.length > 0 ? (
            rows.map((row) => (
              <div key={row.id} className="contents">
                {row.label ? (
                  <dt className="min-w-0 truncate font-mono text-[9px] uppercase tracking-[0.1em] text-white/30">
                    {row.label}
                  </dt>
                ) : (
                  <span aria-hidden="true" />
                )}
                <dd className="min-w-0 text-[12px] leading-snug text-white/75 [overflow-wrap:anywhere]">
                  {row.value}
                </dd>
              </div>
            ))
          ) : (
            <p className="text-[11px] text-white/35">
              Setup details are coming soon.
            </p>
          )}
        </dl>

        <div className="relative h-[112px] w-[42%] min-w-[112px] shrink-0 overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02]">
          <img
            src={image}
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0b0912]/55 via-transparent to-transparent" />
        </div>
      </div>
    </section>
  );
}
