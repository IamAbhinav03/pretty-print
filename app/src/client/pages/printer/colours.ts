import { FILAMENTS, type Colour } from "@shared/filaments";

/** Every colour any filament comes in, once each, in the order the filaments list them. */
export const ALL_COLOURS: Colour[] = [...new Map(FILAMENTS.flatMap((f) => f.colours).map((c) => [c.id, c])).values()];

export const colourById = (id: string | null | undefined): Colour | null => ALL_COLOURS.find((c) => c.id === id) ?? null;
