import { useEffect, useRef, useState } from "react";

import { MK, accentCss } from "@client/ui/scene/ink";
import { ACCENTS, isHexAccent, tidyAccent, type Accent } from "@shared/printer-look";

const RING = "scale-105 shadow-[0_0_0_2px_var(--color-card),0_0_0_4px_var(--color-ink)]";
const SWATCH = "flex-none rounded-full border-2 border-ink outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2";
const RAINBOW = "conic-gradient(#ff5d5d, #ffd23f, #5fd38d, #5bc0eb, #9b5de5, #ff5d5d)";

/**
 * The marker colours a printer can be drawn in, as round swatches, then one
 * more for any colour of your own: the colour wheel, or a hex code typed in.
 * The chosen one is ringed. Dragging round the wheel settles before it is sent.
 */
export function AccentPicker({ value, onChange, label = "Colour", size = 22 }: { value: Accent; onChange: (accent: Accent) => void; label?: string; size?: number }) {
  const own = isHexAccent(value);
  const [hex, setHex] = useState(own ? value : "");
  const [bad, setBad] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (isHexAccent(value)) setHex(value);
  }, [value]);
  useEffect(() => () => clearTimeout(wait.current), []);

  const settle = (accent: Accent) => {
    clearTimeout(wait.current);
    wait.current = setTimeout(() => onChange(accent), 350);
  };
  const typed = (text: string) => {
    setHex(text);
    const accent = tidyAccent(text);
    setBad(text.trim() !== "" && (!accent || !accent.startsWith("#")));
    if (accent?.startsWith("#")) settle(accent);
  };

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      {ACCENTS.map((accent) => {
        const on = accent === value;
        return (
          <button
            key={accent}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={accent}
            title={accent}
            onClick={() => onChange(accent)}
            style={{ background: MK[accent], width: size, height: size }}
            className={`${SWATCH} ${on ? RING : ""}`}
          />
        );
      })}

      <label
        role="radio"
        aria-checked={own}
        aria-label="Your own colour"
        title="Your own colour"
        style={{ background: own ? accentCss(value) : RAINBOW, width: size, height: size }}
        className={`${SWATCH} relative cursor-pointer overflow-hidden focus-within:ring-2 focus-within:ring-link focus-within:ring-offset-2 ${own ? RING : ""}`}
      >
        <input
          type="color"
          value={own ? value : "#ff7a00"}
          onChange={(e) => {
            setHex(e.target.value);
            setBad(false);
            settle(e.target.value as Accent);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>

      <input
        type="text"
        inputMode="text"
        spellCheck={false}
        maxLength={7}
        placeholder="#hex"
        aria-label="Your own colour as a hex code"
        aria-invalid={bad || undefined}
        value={hex}
        onChange={(e) => typed(e.target.value)}
        className={`h-[26px] w-[84px] rounded-md border-2 bg-card px-2 font-mono text-[12px] text-ink outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-link ${
          bad ? "border-oops" : "border-ink/40 focus:border-ink"
        }`}
      />
      {bad && <span className="text-[12px] text-oops">Type it like #ff7a00.</span>}
    </div>
  );
}
