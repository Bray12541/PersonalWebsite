import {
  ArrowUpRight,
  Check,
  Eye,
  Link2,
  MousePointerClick,
  Palette,
  Plus,
  UserRound,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/admin/PageHeader";
import { SocialIcon } from "@/components/public/SocialIcon";
import { buttonVariants } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { displayHost, platformMeta } from "@/lib/platforms";
import { getOwnerProfile } from "@/lib/profile";
import { backgroundMeta, DEFAULT_ACCENT } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

function StatCard({
  label,
  icon: Icon,
  children,
  caption,
}: {
  label: string;
  icon: typeof Eye;
  children: React.ReactNode;
  caption: string;
}) {
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between gap-3">
        <span className="label-mono">{label}</span>
        <Icon className="h-3.5 w-3.5 text-white/25" aria-hidden="true" />
      </div>
      <div className="mt-4 font-display text-3xl font-semibold tracking-tight text-white">
        {children}
      </div>
      <p className="mt-1.5 text-[11px] text-white/40">{caption}</p>
    </div>
  );
}

export default async function OverviewPage() {
  const { owner } = await requireOwner();
  const profile = await getOwnerProfile(owner.id);

  if (!profile) redirect("/admin/profile");

  const links = profile.links;
  const published = links.filter((link) => link.visible).length;
  const totalClicks = links.reduce((sum, link) => sum + link.clicks, 0);

  const checks = [
    { label: "Add a display name", done: Boolean(profile.displayName) },
    { label: "Add an avatar", done: Boolean(profile.avatarUrl) },
    { label: "Write a headline", done: Boolean(profile.headline) },
    { label: "Write a short bio", done: Boolean(profile.bio) },
    { label: "Publish three links", done: published >= 3 },
    {
      label: "Pick a custom accent",
      done: profile.accentColor.toLowerCase() !== DEFAULT_ACCENT,
    },
  ];
  const completed = checks.filter((check) => check.done).length;
  const strength = Math.round((completed / checks.length) * 100);

  return (
    <>
      <PageHeader
        eyebrow="Dashboard"
        title="Overview"
        description={`Signed in as ${owner.email} · member since ${formatDate(
          owner.createdAt,
        )}`}
        actions={
          <>
            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              View profile
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/admin/profile"
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              Edit profile
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Profile views" icon={Eye} caption="All time, one per session">
          {profile.views.toLocaleString("en-US")}
        </StatCard>
        <StatCard label="Link clicks" icon={MousePointerClick} caption="Tracked through redirects">
          {totalClicks.toLocaleString("en-US")}
        </StatCard>
        <StatCard label="Published links" icon={Link2} caption="Visible / total">
          <span className="flex items-baseline gap-1">
            {published}
            <span className="text-lg text-white/25">/ {links.length}</span>
          </span>
        </StatCard>
        <StatCard label="Appearance" icon={Palette} caption={`${backgroundMeta(profile.backgroundStyle).label} background`}>
          <span className="flex items-center gap-2.5 text-lg">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full border border-white/20"
              style={{ backgroundColor: profile.accentColor }}
            />
            <span className="font-mono text-[15px] tracking-tight">
              {profile.accentColor}
            </span>
          </span>
        </StatCard>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
        <section className="panel p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-white">
                Profile strength
              </h2>
              <p className="mt-1 text-[11px] text-white/40">
                {completed} of {checks.length} details complete
              </p>
            </div>
            <span className="font-display text-2xl font-semibold tabular-nums text-white">
              {strength}%
            </span>
          </div>

          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[#22d3ee] transition-[width] duration-500"
              style={{ width: `${strength}%` }}
            />
          </div>

          <ul className="mt-5 space-y-1">
            {checks.map((check) => (
              <li key={check.label}>
                <Link
                  href={
                    check.label.includes("links")
                      ? "/admin/links"
                      : "/admin/profile"
                  }
                  className="flex items-center gap-3 rounded-xl px-2 py-2.5 text-[13px] transition hover:bg-white/[0.03]"
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                      check.done
                        ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
                        : "border-white/10 text-white/25",
                    )}
                  >
                    {check.done ? (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    )}
                  </span>
                  <span
                    className={cn(
                      check.done
                        ? "text-white/35 line-through decoration-white/20"
                        : "text-white/70",
                    )}
                  >
                    {check.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold tracking-tight text-white">
              Your links
            </h2>
            <Link
              href="/admin/links"
              className="text-[11px] text-white/35 transition hover:text-white/70"
            >
              Manage
            </Link>
          </div>

          <ul className="mt-4 divide-y divide-white/[0.06]">
            {links.map((link) => {
              const meta = platformMeta(link.platform);
              return (
                <li
                  key={link.id}
                  className="flex items-center gap-3 py-2.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-white/60">
                    <SocialIcon platform={link.platform} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] text-white/80">
                      {link.label?.trim() || meta.label}
                    </span>
                    <span className="block truncate text-[11px] text-white/40">
                      {link.platform === "email"
                        ? link.url.replace(/^mailto:/i, "")
                        : displayHost(link.url)}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-white/35">
                    {link.clicks} {link.clicks === 1 ? "click" : "clicks"}
                  </span>
                </li>
              );
            })}
          </ul>

          <p className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[10px] leading-relaxed text-white/40">
            <MousePointerClick
              className="mt-0.5 h-3 w-3 shrink-0"
              aria-hidden="true"
            />
            Every link click passes through a tracked redirect.
          </p>
        </section>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link
          href="/admin/profile"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
          Edit identity
        </Link>
        <Link
          href="/admin/links"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          Manage links
        </Link>
      </div>
    </>
  );
}
