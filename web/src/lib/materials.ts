/**
 * What a member can ask for. The admin decides what actually goes on the
 * printer; these are suggestions, and the estimate uses the matching preset
 * on the P2S (0.4 nozzle) — the owner's eSUN presets where they exist.
 */
export type Material = {
  id: string;
  label: string;
  hint: string;
  /** Filament preset the quick estimate slices with. */
  estimatePreset: string;
};

export const MATERIALS: Material[] = [
  { id: "PLA", label: "PLA", hint: "Everyday parts. Crisp and easy.", estimatePreset: "eSUN PLA Basic @Bambu Lab P2S 0.4 nozzle" },
  { id: "PLA+", label: "PLA+", hint: "Tougher PLA, less brittle.", estimatePreset: "eSUN PLA + @Bambu Lab P2S 0.4 nozzle" },
  { id: "PETG", label: "PETG", hint: "Strong, a little flexible, takes heat.", estimatePreset: "eSUN PETG Basic @Bambu Lab P2S 0.4 nozzle" },
  { id: "ABS", label: "ABS", hint: "Heat-resistant. Printed enclosed.", estimatePreset: "eSUN ABS + @Bambu Lab P2S 0.4 nozzle" },
  { id: "ASA", label: "ASA", hint: "Outdoor use, UV-proof.", estimatePreset: "Generic ASA @BBL P2S" },
  { id: "TPU", label: "TPU", hint: "Rubbery and flexible.", estimatePreset: "Generic TPU @BBL P2S" },
  { id: "ANY", label: "Admin's choice", hint: "Whatever suits it best.", estimatePreset: "eSUN PLA Basic @Bambu Lab P2S 0.4 nozzle" },
];

export const DEFAULT_MATERIAL = "PLA";

export function materialById(id: string | null | undefined): Material {
  return MATERIALS.find((m) => m.id === id) ?? MATERIALS[0]!;
}

export type Colour = { name: string; hex: string };

/** "Any colour" is drawn as a neutral swatch and means "whatever is loaded". */
export const ANY_COLOUR: Colour = { name: "Any colour", hex: "#cdd4d9" };

export const COLOURS: Colour[] = [
  ANY_COLOUR,
  { name: "Black", hex: "#1f1f1f" },
  { name: "White", hex: "#f3f1ea" },
  { name: "Grey", hex: "#8b8f94" },
  { name: "Red", hex: "#c8312b" },
  { name: "Orange", hex: "#e8742a" },
  { name: "Yellow", hex: "#f2c230" },
  { name: "Green", hex: "#2f9e5b" },
  { name: "Blue", hex: "#2f6db5" },
  { name: "Purple", hex: "#7a4bb0" },
];
