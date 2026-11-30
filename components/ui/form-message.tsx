import { cn } from "@/lib/utils";

type FormMessageProps = {
  tone?: "error" | "success" | "info";
  className?: string;
  children?: React.ReactNode;
};

export function FormMessage({
  tone = "error",
  className,
  children,
}: FormMessageProps) {
  if (!children) return null;

  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-3.5 py-2.5 text-[12px] leading-relaxed",
        tone === "error" &&
          "border-rose-400/20 bg-rose-500/[0.07] text-rose-200",
        tone === "success" &&
          "border-emerald-400/20 bg-emerald-500/[0.07] text-emerald-200",
        tone === "info" && "border-white/10 bg-white/[0.03] text-white/55",
        className,
      )}
    >
      {children}
    </p>
  );
}
