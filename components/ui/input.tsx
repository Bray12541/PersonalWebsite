import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

import { cn } from "@/lib/utils";

export const inputClass =
  "h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3.5 text-[15px] text-white/90 placeholder:text-white/25 transition focus:border-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25";

export const textareaClass =
  "min-h-32 w-full resize-y rounded-xl border border-white/10 bg-black/30 px-3.5 py-3 text-[15px] leading-relaxed text-white/90 placeholder:text-white/25 transition focus:border-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25";

export const selectClass =
  "h-11 w-full appearance-none rounded-xl border border-white/10 bg-black/30 px-3.5 pr-9 text-[15px] text-white/90 transition focus:border-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(textareaClass, className)} {...props} />;
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(selectClass, className)} {...props}>
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35"
      >
        <path
          d="m4 6 4 4 4-4"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}
