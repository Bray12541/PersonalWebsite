import { NotebookPen, Rss, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { deletePostAction } from "@/app/admin/(dashboard)/posts/actions";
import { ConfirmSubmit } from "@/components/admin/ConfirmSubmit";
import { PageHeader } from "@/components/admin/PageHeader";
import { PostComposer } from "@/components/admin/PostComposer";
import { buttonVariants } from "@/components/ui/button";
import { requireOwner } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { getOwnerPosts } from "@/lib/profile";

export const metadata: Metadata = { title: "Log" };

export default async function AdminPostsPage() {
  const { owner } = await requireOwner();
  const posts = await getOwnerPosts(owner.id);

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Log"
        description="Short status posts. The newest five show in the “tail -f ~/log” panel on your page and everything is in the RSS feed."
        actions={
          <Link
            href="/feed.xml"
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            <Rss className="h-3.5 w-3.5" aria-hidden="true" />
            RSS feed
          </Link>
        }
      />

      <PostComposer />

      {posts.length > 0 ? (
        <div className="mt-4 space-y-3">
          {posts.map((post) => (
            <article key={post.id} className="panel flex items-start gap-4 p-5">
              <div className="min-w-0 flex-1">
                <time
                  dateTime={post.createdAt.toISOString()}
                  className="block font-mono text-[10px] text-white/30"
                >
                  {formatDate(post.createdAt)}
                </time>
                <p className="mt-2 whitespace-pre-line break-words text-[13px] leading-relaxed text-white/70">
                  {post.body}
                </p>
              </div>
              <form action={deletePostAction}>
                <input type="hidden" name="id" value={post.id} />
                <ConfirmSubmit
                  message="Delete this post? This cannot be undone."
                  variant="ghost"
                  size="sm"
                  pendingText="Deleting"
                  aria-label="Delete post"
                  className="h-7 gap-1.5 px-2 text-[11px] text-rose-300/60 hover:text-rose-200"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete
                </ConfirmSubmit>
              </form>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
          <NotebookPen className="h-5 w-5 text-white/20" aria-hidden="true" />
          <p className="text-[13px] text-white/45">No posts yet</p>
          <p className="max-w-xs text-[11px] leading-relaxed text-white/25">
            The log panel appears on your page after the first post.
          </p>
        </div>
      )}
    </>
  );
}
