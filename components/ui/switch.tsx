"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

type SwitchProps = {
  name?: string;
  label?: string;
  description?: string;
  defaultChecked?: boolean;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

export function Switch({
  name,
  label,
  description,
  defaultChecked = false,
  checked,
  onCheckedChange,
  disabled,
  className,
}: SwitchProps) {
  const [internal, setInternal] = useState(defaultChecked);
  const controlled = checked !== undefined;
  const value = controlled ? checked : internal;

  return (
    <label
      className={cn(
        "flex items-center justify-between gap-4",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        className,
      )}
    >
      {label || description ? (
        <span className="min-w-0">
          {label ? (
            <span className="block text-sm font-medium text-white/80">{label}</span>
          ) : null}
          {description ? (
            <span className="mt-0.5 block text-[11px] leading-relaxed text-white/35">
              {description}
            </span>
          ) : null}
        </span>
      ) : null}
      <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
        <input
          type="checkbox"
          name={name}
          className="peer sr-only"
          {...(controlled
            ? { checked: value }
            : { defaultChecked: value })}
          disabled={disabled}
          onChange={(event) => {
            const next = event.target.checked;
            if (!controlled) setInternal(next);
            onCheckedChange?.(next);
          }}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-0 rounded-full border transition",
            value
              ? "border-transparent bg-[var(--accent)]"
              : "border-white/15 bg-white/[0.06]",
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow transition-transform",
            value && "translate-x-5",
          )}
        />
        <span className="absolute inset-0 rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)]/50 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[#050508]" />
      </span>
    </label>
  );
}
