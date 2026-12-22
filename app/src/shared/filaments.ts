/**
 * What people can ask for: the filaments, and the colours each comes in.
 *
 * TO ADD A COLOUR: put it in COLOURS, then list its id under the filaments
 * that have it. To add a filament, copy a block in FILAMENTS.
 */
export type Colour = { id: string; name: string; hex: string };

const COLOURS = {
  black: { id: "black", name: "Black", hex: "#2b2b2b" },
  white: { id: "white", name: "White", hex: "#f7f5ee" },
  grey: { id: "grey", name: "Grey", hex: "#9aa0a6" },
  red: { id: "red", name: "Red", hex: "#e5383b" },
  orange: { id: "orange", name: "Orange", hex: "#ff8c2b" },
  yellow: { id: "yellow", name: "Yellow", hex: "#ffd02e" },
  green: { id: "green", name: "Green", hex: "#37b24d" },
  blue: { id: "blue", name: "Blue", hex: "#3b7dd8" },
  purple: { id: "purple", name: "Purple", hex: "#8e5bd0" },
} satisfies Record<string, Colour>;

type ColourId = keyof typeof COLOURS;
const ALL: ColourId[] = ["black", "white", "grey", "red", "orange", "yellow", "green", "blue", "purple"];

export type Filament = {
  id: string;
  label: string;
  /** One plain line, shown in the dropdown. */
  hint: string;
  colours: Colour[];
  /** The slicer preset used to weigh an upload. */
  weighWith: string;
};

const pick = (ids: ColourId[]): Colour[] => ids.map((id) => COLOURS[id]);

export const FILAMENTS: Filament[] = [
  { id: "PLA", label: "PLA", hint: "Good for almost everything", colours: pick(ALL), weighWith: "eSUN PLA Basic @Bambu Lab P2S 0.4 nozzle" },
  { id: "PETG", label: "PETG", hint: "Tougher, fine in the sun", colours: pick(ALL), weighWith: "eSUN PETG Basic @Bambu Lab P2S 0.4 nozzle" },
  { id: "ABS", label: "ABS", hint: "Strong and heat-proof", colours: pick(ALL), weighWith: "eSUN ABS + @Bambu Lab P2S 0.4 nozzle" },
  { id: "TPU", label: "TPU", hint: "Bendy, like rubber", colours: pick(ALL), weighWith: "Generic TPU @BBL P2S" },
];

export const FILAMENT_IDS = FILAMENTS.map((f) => f.id) as [string, ...string[]];

/** Jobs from before the redesign asked for "PLA+" or "ANY"; both print as PLA. */
export function filamentById(id: string | null | undefined): Filament | null {
  if (!id) return null;
  const known = id === "PLA+" || id === "ANY" ? "PLA" : id;
  return FILAMENTS.find((f) => f.id === known) ?? null;
}

export function colourOf(filamentId: string | null | undefined, name: string | null | undefined): Colour | null {
  return filamentById(filamentId)?.colours.find((c) => c.name === name || c.id === name) ?? null;
}
