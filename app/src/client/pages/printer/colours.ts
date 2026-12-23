import type { Colour } from "@shared/filaments";
import { PALETTE, colourLabel, hexOfColourId, paletteColour } from "@shared/profile-colours";

/** Every palette colour any filament comes in, once each, in the order the filaments list them. */
export const ALL_COLOURS: Colour[] = PALETTE;

export const colourById = (id: string | null | undefined): Colour | null => paletteColour(id);

/**
 * A profile colour's look: `hex` its (first) colour, `swatch` what a Swatch
 * draws (the stops for a gradient), and its words: palette, custom
 * ("#1A2B3C", with its own name if given) or "Gradient #… → #…".
 */
export const profileColourLook = (c: { colourId: string; name?: string | null; stops?: string[] | null }) => {
  const hex = hexOfColourId(c.colourId);
  return { hex, swatch: c.stops && c.stops.length > 1 ? c.stops : hex, name: colourLabel(c.colourId, c.name, c.stops) };
};
