export type AvatarTone = "aqua" | "sun" | "chrome" | "mint" | "cream";

const FILL: Record<AvatarTone, string> = {
  aqua: "bg-aqua",
  sun: "bg-sun",
  chrome: "bg-chrome",
  mint: "bg-mint",
  cream: "bg-cream-2",
};

/** Initials in a ringed disc. Decorative: put the person's name in text nearby. */
export function Avatar({
  initials,
  tone = "aqua",
  size = 32,
  className = "",
}: {
  initials: string;
  tone?: AvatarTone;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`inline-flex flex-none items-center justify-center rounded-full border-[3px] border-ink font-mono font-bold uppercase text-ink ${FILL[tone]} ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
    >
      {initials.slice(0, 2)}
    </span>
  );
}
