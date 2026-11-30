export default function AdminLoading() {
  return (
    <div className="animate-pulse">
      <div className="h-3 w-24 rounded bg-white/[0.06]" />
      <div className="mt-3 h-9 w-52 rounded bg-white/[0.08]" />
      <div className="mt-3 h-3 w-80 max-w-full rounded bg-white/[0.05]" />

      <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="panel h-36 p-5">
            <div className="h-2.5 w-20 rounded bg-white/[0.06]" />
            <div className="mt-5 h-8 w-12 rounded bg-white/[0.08]" />
            <div className="mt-3 h-2 w-24 rounded bg-white/[0.05]" />
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="panel h-72" />
        <div className="panel h-72" />
      </div>
    </div>
  );
}
