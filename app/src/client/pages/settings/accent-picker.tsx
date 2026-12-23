import { useEffect, useRef, useState } from "react";

import { ColourPopover } from "@client/ui/colour-picker";
import { MK, accentCss } from "@client/ui/scene/ink";
import { ACCENTS, isHexAccent, type Accent } from "@shared/printer-look";

const RING = "scale-105 shadow-[0_0_0_2px_var(--color-card),0_0_0_4px_var(--color-ink)]";
const SWATCH = "flex-none rounded-full border-2 border-ink outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2";
const RAINBOW = "conic-gradient(#ff5d5d, #ffd23f, #5fd38d, #5bc0eb, #9b5de5, #ff5d5d)";

/**
 * The marker colours a printer can be drawn in, as round swatches, then one
 * more for any colour of your own: it opens the site's colour picker (a
 * square, a hue strip and a hex box). The chosen one is ringed. Dragging
 * settles before it is sent. Accents are always one colour, never a gradient.
 */
export function AccentPicker({ value, onChange, label = "Colour", size = 22 }: { value: Accent; onChange: (accent: Accent) => void; label?: string; size?: number }) {
  // What the own-colour swatch shows while a drag settles.
  const [draft, setDraft] = useState<string | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const own = draft !== null || isHexAccent(value);
  const shown = draft ?? (isHexAccent(value) ? value : null);

  useEffect(() => setDraft(null), [value]);
  useEffect(() => () => clearTimeout(wait.current), []);

  const settle = (hex: string) => {
    setDraft(hex);
    clearTimeout(wait.current);
    // Stored as lower-case "#rrggbb", as tidyAccent keeps them.
    wait.current = setTimeout(() => onChange(hex.toLowerCase() as Accent), 350);
  };

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-2">
      {ACCENTS.map((accent) => {
        const on = accent === value && draft === null;
        return (
          <button
            key={accent}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={accent}
            title={accent}
            onClick={() => {
              clearTimeout(wait.current);
              setDraft(null);
              onChange(accent);
            }}
            style={{ background: MK[accent], width: size, height: size }}
            className={`${SWATCH} ${on ? RING : ""}`}
          />
        );
      })}

      <ColourPopover label="Your own colour" value={(shown ?? "#FF7A00").toUpperCase()} onChange={(v) => typeof v === "string" && settle(v)}>
        <button
          type="button"
          role="radio"
          aria-checked={own}
          aria-label={shown ? `Your own colour, ${shown}` : "Your own colour"}
          title={shown ?? "Your own colour"}
          style={{ background: shown ? accentCss(shown) : RAINBOW, width: size, height: size }}
          className={`${SWATCH} cursor-pointer ${own ? RING : ""}`}
        />
      </ColourPopover>
      {shown && <span className="font-mono text-[12px] uppercase text-quiet">{shown}</span>}
    </div>
  );
}
