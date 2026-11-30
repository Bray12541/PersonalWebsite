import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type FieldProps = {
  label: string;
  htmlFor?: string;
  meta?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
};

export function Field({
  label,
  htmlFor,
  meta,
  error,
  optional,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={htmlFor}
          className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/45"
        >
          {label}
        </label>
        <span className="shrink-0 text-[10px] text-white/35">
          {meta ?? (optional ? "Optional" : "")}
        </span>
      </div>
      {children}
      {error ? (
        <p className="text-[11px] text-rose-300" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
