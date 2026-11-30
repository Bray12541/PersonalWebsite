export function SystemPanelSkeleton() {
  return (
    <section
      className="mt-14 animate-pulse overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02] sm:mt-16"
      aria-label="Loading system telemetry"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/45">
            System
          </span>
          <span aria-hidden="true" className="h-px w-7 bg-white/10" />
          <span className="text-[11px] text-white/35">Reading hardware…</span>
        </div>
        <span className="h-2 w-10 rounded bg-white/[0.06]" />
      </header>

      <div className="grid gap-7 px-5 py-6 sm:grid-cols-3 sm:gap-8 sm:px-7 sm:py-7">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index}>
            <div className="flex items-baseline justify-between">
              <span className="h-2.5 w-10 rounded bg-white/[0.06]" />
              <span className="h-5 w-12 rounded bg-white/[0.07]" />
            </div>
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.05]" />
            <div className="mt-2.5 h-2 w-32 rounded bg-white/[0.05]" />
          </div>
        ))}
      </div>

      <div className="grid gap-px border-t border-white/[0.06] bg-white/[0.06] sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="bg-[#07080d] px-5 py-4 sm:px-6">
            <div className="h-2 w-16 rounded bg-white/[0.05]" />
            <div className="mt-2 h-2.5 w-28 rounded bg-white/[0.07]" />
          </div>
        ))}
      </div>
    </section>
  );
}
