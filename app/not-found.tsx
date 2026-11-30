import Link from "next/link";

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6 text-center">
      <div className="aurora-field aurora-drift absolute inset-0 opacity-50" />
      <div className="motion-page relative">
        <p className="label-mono">Error 404</p>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-white">
          This page does not exist
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/45">
          The link may be old, or the address may have a typo.
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex h-10 items-center rounded-full border border-white/15 bg-white/[0.04] px-5 text-sm text-white/80 transition hover:bg-white/[0.08] hover:text-white"
        >
          Back to profile
        </Link>
      </div>
    </main>
  );
}
