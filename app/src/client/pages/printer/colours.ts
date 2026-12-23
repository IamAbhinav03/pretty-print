import type { Colour } from "@shared/filaments";
import { PALETTE, colourLabel, hexOfColourId, paletteColour } from "@shared/profile-colours";

/** Every palette colour any filament comes in, once each, in the order the filaments list them. */
export const ALL_COLOURS: Colour[] = PALETTE;

export const colourById = (id: string | null | undefined): Colour | null => paletteColour(id);

/** A profile colour's swatch hex and words: palette or custom ("#1A2B3C", with its own name if given). */
export const profileColourLook = (c: { colourId: string; name?: string | null }) => ({ hex: hexOfColourId(c.colourId), name: colourLabel(c.colourId, c.name) });
