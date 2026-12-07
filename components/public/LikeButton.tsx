"use client";

import { Heart } from "lucide-react";
import { useEffect, useState, useTransition } from "react";

import { likeAction } from "@/app/actions";
import { cn } from "@/lib/utils";

type LikeButtonProps = {
  targetType: "video" | "guestbook" | "suggestion";
  targetId: string;
  initialCount: number;
  size?: "sm" | "md";
};

const STORAGE_KEY = "personal:liked";

function readLiked(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** One like per visitor; the server ignores repeats, this just remembers it. */
export function LikeButton({
  targetType,
  targetId,
  initialCount,
  size = "sm",
}: LikeButtonProps) {
  const key = `${targetType}:${targetId}`;
  const [count, setCount] = useState(initialCount);
  const [liked, setLiked] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setLiked(readLiked().includes(key));
  }, [key]);

  function like() {
    if (liked || pending) return;
    setLiked(true);
    setCount((value) => value + 1);

    startTransition(async () => {
      const result = await likeAction(targetType, targetId).catch(() => null);
      if (!result?.ok) {
        setLiked(false);
        setCount((value) => Math.max(0, value - 1));
        return;
      }
      if (typeof result.count === "number") setCount(result.count);
      try {
        const next = [...new Set([...readLiked(), key])].slice(-500);
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage may be unavailable; the server still dedupes.
      }
    });
  }

  return (
    <button
      type="button"
      onClick={like}
      aria-pressed={liked}
      aria-label={liked ? `Liked (${count})` : `Like (${count})`}
      disabled={pending}
      className={cn(
        "like-button inline-flex items-center gap-1.5 rounded-sm border font-mono tabular-nums transition",
        size === "md" ? "px-2.5 py-1.5 text-[11px]" : "px-1.5 py-0.5 text-[10px]",
        liked
          ? "border-[var(--accent)]/60 text-[var(--accent)] shadow-[0_0_10px_var(--accent)]/40"
          : "border-[color:var(--term-line-soft)] text-[color:var(--term-muted)] hover:border-[var(--accent)]/60 hover:text-[var(--accent)]",
        pending && "opacity-70",
      )}
      data-liked={liked ? "true" : undefined}
    >
      <Heart
        className={cn("t-hacker", size === "md" ? "h-3.5 w-3.5" : "h-3 w-3", liked && "fill-current")}
        strokeWidth={1.8}
        aria-hidden="true"
      />
      {/* Bunny theme: a carrot instead of a heart. */}
      <span aria-hidden="true" className="like-carrot t-bunny">
        🥕
      </span>
      {count}
    </button>
  );
}
