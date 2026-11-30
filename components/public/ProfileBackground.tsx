import { isBackgroundId } from "@/lib/theme";

type ProfileBackgroundProps = {
  background: string;
  accent: string;
  glow: boolean;
};

export function ProfileBackground({
  background,
  accent,
  glow,
}: ProfileBackgroundProps) {
  const style = isBackgroundId(background) ? background : "aurora";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute inset-0 bg-[#050508]" />

      {style === "aurora" ? (
        <div className="aurora-field aurora-drift absolute -inset-[6%] opacity-80" />
      ) : null}

      {style === "grid" ? (
        <div className="grid-field absolute inset-0" />
      ) : null}

      {style === "grain" ? (
        <div className="grain-field absolute inset-0" />
      ) : null}

      {glow ? (
        <div
          className="absolute left-[8%] top-[24%] h-[360px] w-[360px] rounded-full blur-[130px] sm:h-[520px] sm:w-[520px]"
          style={{ backgroundColor: accent, opacity: 0.12 }}
        />
      ) : null}

      <div className="absolute inset-x-0 top-0 h-[55vh] bg-gradient-to-b from-black/25 to-transparent" />
    </div>
  );
}
