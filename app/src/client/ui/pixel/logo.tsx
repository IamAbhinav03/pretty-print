/**
 * The mark: a little printer doodled in marker. A yellow frame with an ink
 * outline, a glass door, the nozzle laying down a pink print, and a blue
 * sparkle because it came out nicely. The name is hand-lettered, with a
 * swipe of marker under "Print".
 */

/*
 * Its yellow, pink and blue never change. The ink, the glass and the shadow
 * follow the theme: tone "light" sits on paper or a card, tone "dark" on the
 * chrome (the sidebar and phone bars), whatever colour a theme makes that.
 */
const INK = { light: "var(--color-ink)", dark: "var(--color-on-night)" } as const;
const GLASS = { light: "var(--color-card)", dark: "var(--color-night-2)" } as const;
const SHADOW = { light: "var(--color-drop)", dark: "color-mix(in srgb, var(--color-night) 75%, black)" } as const;

function Mark({ size, tone, title }: { size: number; tone: "light" | "dark"; title?: string }) {
  const ink = INK[tone];
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className="flex-none -rotate-3 overflow-visible"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="none"
      stroke={ink}
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Hard shadow, a little off. */}
      <path d="M10 10.5Q9.6 8 12.2 7.9L41.6 7.4Q44.2 7.4 44.2 10L44.6 39.4Q44.6 42 42 42L11.4 42.5Q8.8 42.5 8.9 40Z" fill={SHADOW[tone]} stroke="none" />
      {/* Frame */}
      <path d="M6.6 8.4Q6.4 5.6 9.2 5.6L38.8 5.1Q41.6 5.1 41.6 7.9L42 37.2Q42 40 39.2 40L8.8 40.5Q6 40.5 6.1 37.7Z" fill="#ffd23f" />
      {/* Glass door */}
      <path d="M11.4 12.2Q24 11.4 36.8 12Q37.2 22.6 36.7 33.6Q24 34.2 11.5 33.7Q11 22.8 11.4 12.2Z" fill={GLASS[tone]} strokeWidth={2.2} />
      {/* Gantry and nozzle */}
      <path d="M11.6 16.6Q24 15.8 36.6 16.4" strokeWidth={2.2} />
      <path d="M21.4 14.4Q24.2 14 27 14.4L26.4 18.6L24.2 21L22 18.6Z" fill={ink} strokeWidth={1.8} />
      {/* The print: a little pink vase with its layers */}
      <path d="M18.2 33.4Q17.4 28.2 19.6 25.4Q24 24.6 28.6 25.2Q30.8 28.2 30 33.4" fill="#ff3d7f" strokeWidth={2.2} />
      <path d="M19 29.4Q24 28.8 29.4 29.3" strokeWidth={1.6} stroke="var(--color-on-marker)" opacity={0.55} />
      {/* Feet */}
      <path d="M11.5 40.6V43.4M36.6 40.3V43.2" />
      {/* Sparkle */}
      <path d="M44.6 1.6Q45 4.6 47.2 5.4Q45 6.2 44.6 9.2Q44.2 6.2 42 5.4Q44.2 4.6 44.6 1.6Z" fill="#2f4bff" strokeWidth={1.6} />
    </svg>
  );
}

/**
 * The Pretty Print mark, and its name with `withName`. `size` is the mark's
 * width in px.
 */
export function Logo({ size = 32, withName, tone = "light", className = "" }: { size?: number; withName?: boolean; tone?: "light" | "dark"; className?: string }) {
  const mark = <Mark size={size} tone={tone} title={withName ? undefined : "Pretty Print"} />;
  if (!withName) return <span className={`inline-flex ${className}`}>{mark}</span>;
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {mark}
      <span className={`font-hand whitespace-nowrap leading-none ${tone === "dark" ? "text-on-night" : "text-text"}`} style={{ fontSize: Math.max(17, size * 0.7), fontWeight: 800 }}>
        Pretty{" "}
        <span className="relative isolate inline-block">
          <svg aria-hidden viewBox="0 0 100 12" preserveAspectRatio="none" className="absolute -bottom-[0.1em] left-[-4%] -z-10 h-[0.42em] w-[108%] overflow-visible">
            <path d="M3 7.5C25 4 50 9.5 72 6.2S92 5 97 6.8" fill="none" stroke="#ff3d7f" strokeWidth={8} strokeLinecap="round" opacity={0.9} />
          </svg>
          Print
        </span>
      </span>
    </span>
  );
}
