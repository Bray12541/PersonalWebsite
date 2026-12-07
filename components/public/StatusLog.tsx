import { Rss, ScrollText } from "lucide-react";

import { getRecentPosts } from "@/lib/profile";
import { ThemeText } from "@/components/public/ThemeText";

function stamp(date: Date, now: number) {
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "$ tail -f ~/log": the owner's newest status posts. Hidden until the first. */
export async function StatusLog() {
  const posts = await getRecentPosts(5);
  if (posts.length === 0) return null;
  const now = Date.now();

  return (
    <section id="log" className="dashboard-card motion-lift flex flex-col overflow-hidden p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <ScrollText className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="tail -f ~/log" bunny="📝 Burrow log" />
            </h2>
            <p className="term-label mt-1"><ThemeText hacker="// status_updates" bunny="what's new" /></p>
          </div>
        </div>
        <a
          href="/feed.xml"
          className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-[color:var(--term-muted)] transition hover:text-[color:var(--term-bright)]"
        >
          <Rss className="h-3 w-3" aria-hidden="true" />
          rss
        </a>
      </div>

      <ol className="mt-4 space-y-3">
        {posts.map((post) => (
          <li key={post.id} className="flex gap-3 font-mono text-[11.5px] leading-[1.7]">
            <time
              dateTime={post.createdAt.toISOString()}
              title={post.createdAt.toISOString()}
              className="w-12 shrink-0 text-right text-[color:var(--term-muted)]"
            >
              [{stamp(post.createdAt, now)}]
            </time>
            <p className="min-w-0 flex-1 whitespace-pre-line break-words text-[color:var(--term-body)]">
              {post.body}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
