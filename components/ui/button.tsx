import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "button-press inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition duration-150 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-white text-[#08080c] shadow-[0_10px_40px_-12px_rgba(255,255,255,0.45)] hover:bg-white/90",
        secondary:
          "border border-white/12 bg-white/[0.04] text-white/80 hover:border-white/20 hover:bg-white/[0.08] hover:text-white",
        ghost: "text-white/55 hover:bg-white/[0.05] hover:text-white",
        accent:
          "bg-[var(--accent)] text-white shadow-[0_10px_36px_-14px_var(--accent)] hover:brightness-110",
        danger:
          "border border-rose-400/25 bg-rose-500/10 text-rose-200 hover:border-rose-400/40 hover:bg-rose-500/15",
      },
      size: {
        sm: "h-8 px-3 text-[12px]",
        md: "h-10 px-4",
        lg: "h-11 px-5",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
