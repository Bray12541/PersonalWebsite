import { Eye } from "lucide-react";

import { formatClock } from "@/lib/watch-progress";
import { cn } from "@/lib/utils";

export type AdminWatchRecord = {
  videoId: string;
  title: string;
  sisOnly: boolean;
  ip: string;
  country: string | null;
  device: string;
  position: number;
  duration: number | null;
  firstSeen: number;
  lastSeen: number;
  live: boolean;
};

function ago(ms: number, now: number) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

function flag(country: string) {
  return String.fromCodePoint(...[...country].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

/** Who is watching Movies & more, and where each viewer left off. */
export function WatchLog({ records, now }: { records: AdminWatchRecord[]; now: number }) {
  const live = records.filter((record) => record.live).length;

  return (
    <section className="panel mt-4 p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45">
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">Who&apos;s watching</h2>
          <p className="text-xs text-white/45">
            {live > 0 ? `${live} watching now · ` : ""}
            Viewers over the last 7 days and where they stopped. Updates every 10 seconds.
          </p>
        </div>
      </div>

      {records.length === 0 ? (
        <p className="mt-4 text-sm text-white/40">Nobody has played a video yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-white/[0.06]">
          {records.map((record) => {
            const percent =
              record.duration && record.duration > 0
                ? Math.min(100, (record.position / record.duration) * 100)
                : null;
            return (
              <li
                key={`${record.ip}:${record.videoId}:${record.firstSeen}`}
                className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        record.live ? "bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/70" : "bg-white/20",
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate font-mono text-sm text-white/85">{record.ip}</span>
                    {record.country ? (
                      <span className="text-xs text-white/50" title={record.country}>
                        {flag(record.country)} {record.country}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 pl-4 text-xs text-white/40">
                    {record.device} ·{" "}
                    {record.live ? (
                      <span className="text-emerald-300/90">watching now</span>
                    ) : (
                      `left ${ago(record.lastSeen, now)}`
                    )}
                  </p>
                </div>

                <div className="min-w-0 pl-4 sm:pl-0">
                  <p className="truncate text-sm text-white/80">
                    {record.title}
                    {record.sisOnly ? (
                      <span className="ml-2 rounded border border-violet-300/30 px-1.5 py-px text-[10px] uppercase tracking-wide text-violet-200/80">
                        Sis
                      </span>
                    ) : null}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className={cn("h-full rounded-full", record.live ? "bg-emerald-400/80" : "bg-violet-400/70")}
                        style={{ width: `${percent ?? 0}%` }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-white/55">
                      {formatClock(record.position)}
                      {record.duration ? ` / ${formatClock(record.duration)}` : ""}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
