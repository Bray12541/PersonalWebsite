/* eslint-disable @next/next/no-img-element */

import { Check, Film, Lightbulb, Lock, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { lockSisMoviesAction } from "@/app/movies/actions";
import { LikeButton } from "@/components/public/LikeButton";
import { MaintenancePage, maintenanceOn } from "@/components/public/MaintenancePage";
import { MoviesShell } from "@/components/public/MoviesShell";
import { SuggestionForm } from "@/components/public/SuggestionForm";
import { SisUnlockForm } from "@/components/public/SisUnlockForm";
import { WatchProgressBar } from "@/components/public/VideoPlayer";
import { WatchingBadge, WatchingSummary } from "@/components/public/WatchingNow";
import { getMovieSuggestions, getPublicVideos, getSisVideos } from "@/lib/profile";
import { sisMoviesConfigured, sisUnlocked } from "@/lib/sis-movies";
import { formatDuration } from "@/lib/videos";
import { SoftText, ThemeText } from "@/components/public/ThemeText";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Movies & more" };

type MoviesPageProps = { searchParams: Promise<{ tab?: string | string[] }> };

type TabId = "watch" | "sis" | "suggest";

function Tabs({
  active,
  videos,
  sis,
  suggestions,
}: {
  active: TabId;
  videos: number;
  /** null while locked: the count stays hidden too. */
  sis: number | null;
  suggestions: number;
}) {
  const tabs = [
    { id: "watch", href: "/movies", label: "watch", bunny: "🎬 Watch", count: String(videos) },
    { id: "sis", href: "/movies?tab=sis", label: "sis_movies", bunny: "Sis Movies", count: sis === null ? "locked" : String(sis) },
    { id: "suggest", href: "/movies?tab=suggestions", label: "suggestions", bunny: "💡 Suggestions", count: String(suggestions) },
  ] as const;

  return (
    <nav aria-label="Movies & more sections" className="mb-5 flex gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={active === tab.id ? "page" : undefined}
          className="movies-tab"
        >
          <span aria-hidden="true" className="term-accent t-hacker">
            {active === tab.id ? ">" : "$"}
          </span>
          {tab.id === "sis" && tab.count === "locked" ? (
            <Lock className="h-3 w-3 text-[color:var(--term-muted)]" aria-hidden="true" />
          ) : null}
          <ThemeText hacker={tab.label} bunny={tab.bunny} />
          {tab.count ? (
            <span className="text-[color:var(--term-muted)]">
              <ThemeText hacker={`[${tab.count}]`} bunny={tab.count === "locked" ? "" : tab.count} />
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

function timeAgo(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just_now";
  if (minutes < 60) return `${minutes}m_ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h_ago`;
  return `${Math.floor(hours / 24)}d_ago`;
}

async function SuggestionsView() {
  const suggestions = await getMovieSuggestions();
  const open = suggestions.filter((item) => item.status === "open");
  const added = suggestions.filter((item) => item.status === "added");
  const now = Date.now();

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
      <section className="dashboard-card p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <Lightbulb className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="suggest_something" bunny="💡 Suggest something" />
            </h2>
            <p className="term-label mt-1"><ThemeText hacker="// what should be added next?" bunny="what should be added next?" /></p>
          </div>
        </div>
        <div className="mt-4">
          <SuggestionForm />
        </div>
      </section>

      <section className="dashboard-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="term-heading">
            <span aria-hidden="true" className="term-accent">
              $
            </span>
            <ThemeText hacker="requested" bunny="📋 Requested" />
          </h2>
          <span className="font-mono text-[10px] text-[color:var(--term-muted)]">
            +1 the ones you want
          </span>
        </div>

        {open.length > 0 ? (
          <ol className="mt-4 space-y-3">
            {open.map((item) => (
              <li key={item.id} className="flex items-start gap-3">
                <LikeButton
                  targetType="suggestion"
                  targetId={item.id}
                  initialCount={item.likes}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold leading-snug text-[color:var(--term-bright)] [overflow-wrap:anywhere]">
                    {item.title}
                  </p>
                  {item.note ? (
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--term-body)] [overflow-wrap:anywhere]">
                      {item.note}
                    </p>
                  ) : null}
                  <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
                    {item.name ? `${item.name} · ` : ""}
                    <SoftText text={timeAgo(now - item.createdAt.getTime())} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-6 py-6 text-center font-mono text-[11px] text-[color:var(--term-muted)]">
            <ThemeText hacker="no_requests_yet — be the first" bunny="No requests yet. Be the first! 🐰" />
          </p>
        )}

        {added.length > 0 ? (
          <div className="mt-6 border-t border-[color:var(--term-line-soft)] pt-4">
            <p className="term-label"><SoftText text="// already_added" /></p>
            <ul className="mt-2 space-y-1.5">
              {added.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2 text-[12px] text-[color:var(--term-body)]"
                >
                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  <span className="truncate">{item.title}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}

type ListedVideo = Awaited<ReturnType<typeof getPublicVideos>>[number];

function VideoGrid({ videos }: { videos: ListedVideo[] }) {
  return (
    <ul className="video-grid grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {videos.map((video) => {
        const duration = formatDuration(video.durationSec);
        return (
          <li key={video.id}>
            <Link
              href={`/movies/${video.id}`}
              className="dashboard-card motion-lift group block overflow-hidden"
            >
              <div className="term-media relative aspect-video w-full overflow-hidden border-0 border-b">
                {video.posterName ? (
                  <img
                    src={`/movies/${video.id}/poster?v=2`}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Film className="h-8 w-8 text-[var(--accent)]/25" aria-hidden="true" />
                  </div>
                )}
                <WatchProgressBar id={video.id} />
                <WatchingBadge id={video.id} />
                <span
                  aria-hidden="true"
                  className="absolute inset-0 flex items-center justify-center bg-[#010402]/0 opacity-0 transition group-hover:bg-[#010402]/45 group-hover:opacity-100"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--accent)]/60 bg-[#010402]/70 text-[var(--accent)] shadow-[0_0_18px_var(--accent)]">
                    <Play className="ml-0.5 h-5 w-5" aria-hidden="true" />
                  </span>
                </span>
                {duration ? (
                  <span className="absolute bottom-2 right-2 rounded-sm bg-[#010402]/80 px-1.5 py-0.5 font-mono text-[10px] text-[color:var(--term-bright)]">
                    {duration}
                  </span>
                ) : null}
              </div>
              <div className="p-4">
                <h2 className="line-clamp-2 text-[14px] font-semibold leading-snug text-[color:var(--term-bright)]">
                  {video.title}
                </h2>
                <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)]">
                  {video.views} {video.views === 1 ? "view" : "views"} ·{" "}
                  {video.likes > 0 ? `${video.likes} ♥ · ` : null}
                  {video.createdAt.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

async function SisView({ videos }: { videos: ListedVideo[] | null }) {
  if (videos === null) {
    const configured = await sisMoviesConfigured();
    return (
      <section className="dashboard-card mx-auto max-w-xl p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <Lock className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="sudo ./sis_movies" bunny="🔒 Sis Movies" />
            </h2>
            <p className="term-label mt-1"><ThemeText hacker="// password required" bunny="password required" /></p>
          </div>
        </div>
        {configured ? (
          <SisUnlockForm />
        ) : (
          <p className="mt-5 font-mono text-[11px] text-[color:var(--term-muted)]">
            locked — not open yet.
          </p>
        )}
      </section>
    );
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 font-mono text-[10px] text-[color:var(--term-muted)]">
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{"// unlocked on this device"}</span>
          <WatchingSummary tab="sis" />
        </span>
        <form action={lockSisMoviesAction}>
          <button type="submit" className="term-accent underline-offset-4 hover:underline">
            lock
          </button>
        </form>
      </div>
      {videos.length > 0 ? (
        <VideoGrid videos={videos} />
      ) : (
        <div className="dashboard-card flex min-h-[200px] items-center justify-center p-8 text-center font-mono text-[11px] text-[color:var(--term-muted)]">
          <ThemeText hacker="nothing_here_yet" bunny="Nothing here yet 🐰" />
        </div>
      )}
    </>
  );
}

export default async function MoviesPage({ searchParams }: MoviesPageProps) {
  if (maintenanceOn()) return <MaintenancePage />;

  const { tab } = await searchParams;
  const [videos, suggestions, unlocked] = await Promise.all([
    getPublicVideos(),
    getMovieSuggestions(),
    sisUnlocked(),
  ]);
  const active: TabId =
    tab === "suggestions"
      ? "suggest"
      : tab === "sis"
        ? "sis"
        : "watch";
  const sisVideos = unlocked ? await getSisVideos() : null;
  const openCount = suggestions.filter((item) => item.status === "open").length;

  return (
    <MoviesShell
      prompt={
        active === "suggest"
          ? "personal@localhost:~$ cat ./requests"
          : active === "sis"
            ? "personal@localhost:~$ ls ./sis_movies"
            : "personal@localhost:~$ ls ./movies"
      }
    >
      <Tabs
        active={active}
        videos={videos.length}
        sis={sisVideos ? sisVideos.length : null}
        suggestions={openCount}
      />
      {active === "suggest" ? (
        <SuggestionsView />
      ) : active === "sis" ? (
        <SisView videos={sisVideos} />
      ) : videos.length > 0 ? (
        <>
          <div className="mb-4 font-mono text-[10px] text-[color:var(--term-muted)]">
            <WatchingSummary tab="watch" />
          </div>
          <VideoGrid videos={videos} />
        </>
      ) : (
        <div className="dashboard-card flex min-h-[260px] flex-col items-center justify-center p-8 text-center">
          <Film className="h-6 w-6 text-[var(--accent)]/30" strokeWidth={1.5} aria-hidden="true" />
          <p className="mt-3 font-mono text-[11px] text-[color:var(--term-muted)]">
            <ThemeText hacker="no_videos_yet" bunny="No movies yet" /> — check back soon, or{" "}
            <Link
              href="/movies?tab=suggestions"
              className="term-accent underline underline-offset-2"
            >
              suggest something
            </Link>
          </p>
        </div>
      )}
    </MoviesShell>
  );
}
