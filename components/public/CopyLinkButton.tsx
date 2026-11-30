"use client";

import { Check, Crown } from "lucide-react";

import { CopyButton } from "@/components/ui/copy-button";

export function CopyLinkButton({
  url,
  compact = false,
}: {
  url: string;
  compact?: boolean;
}) {
  return (
    <CopyButton
      value={url}
      label="Copy link"
      copiedLabel="Copied"
      compact={compact}
      idleIcon={<Crown className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
      copiedIcon={<Check className="h-4 w-4" aria-hidden="true" />}
      className={cnClass(compact)}
    />
  );
}

function cnClass(compact: boolean) {
  return compact
    ? "dashboard-icon-button h-10 w-10 p-0"
    : "h-9 rounded-full border-white/15 bg-black/45 px-4 text-xs text-white/75 backdrop-blur-md hover:border-white/25 hover:bg-black/60 hover:text-white";
}
