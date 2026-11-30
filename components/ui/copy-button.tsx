"use client";

import { Check, Copy } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CopyButtonProps = {
  value: string;
  label?: string;
  copiedLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "accent";
  size?: "sm" | "md" | "lg";
  className?: string;
  compact?: boolean;
  idleIcon?: ReactNode;
  copiedIcon?: ReactNode;
};

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
  variant = "secondary",
  size = "sm",
  className,
  compact = false,
  idleIcon,
  copiedIcon,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    let didCopy = false;

    try {
      await navigator.clipboard.writeText(value);
      didCopy = true;
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "-9999px";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();

      try {
        didCopy = document.execCommand("copy");
      } catch {
        didCopy = false;
      } finally {
        textarea.remove();
      }
    }

    if (!didCopy) return;

    setCopied(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2_000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(buttonVariants({ variant, size }), className)}
      aria-label={copied ? copiedLabel : label}
      aria-live="polite"
      title={copied ? copiedLabel : label}
    >
      {compact ? (
        copied ? (
          copiedIcon ?? <Check className="h-4 w-4" aria-hidden="true" />
        ) : (
          idleIcon ?? <Copy className="h-4 w-4" aria-hidden="true" />
        )
      ) : copied ? (
        <>
          {copiedIcon ?? <Check className="h-3.5 w-3.5" aria-hidden="true" />}
          {copiedLabel}
        </>
      ) : (
        <>
          {idleIcon ?? <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {label}
        </>
      )}
    </button>
  );
}
