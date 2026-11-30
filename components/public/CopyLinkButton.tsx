"use client";

import { CopyButton } from "@/components/ui/copy-button";

export function CopyLinkButton({ url }: { url: string }) {
  return (
    <CopyButton
      value={url}
      label="Copy link"
      copiedLabel="Link copied"
      className="h-9 rounded-full border-white/15 bg-black/45 px-4 text-xs text-white/75 backdrop-blur-md hover:border-white/25 hover:bg-black/60 hover:text-white"
    />
  );
}
