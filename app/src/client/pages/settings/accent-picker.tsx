import { MK } from "@client/ui/scene/ink";
import { ACCENTS, type Accent } from "@shared/printer-look";

/** The marker colours a printer can be drawn in, as round swatches; the chosen one is ringed. */
export function AccentPicker({ value, onChange, label = "Colour", size = 22 }: { value: Accent; onChange: (accent: Accent) => void; label?: string; size?: number }) {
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
            className={`flex-none rounded-full border-2 border-ink outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2 ${
              on ? "scale-105 shadow-[0_0_0_2px_var(--color-card),0_0_0_4px_var(--color-ink)]" : ""
            }`}
          />
        );
      })}
    </div>
  );
}
