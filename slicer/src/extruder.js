/*
 * Which nozzle or toolhead a plate prints with. `extruder` is the printer's
 * own index, from 0 (an H2's 0 is the right nozzle, 1 the left; a toolchanger's
 * 0 is T1). Printers with one nozzle ignore it.
 */

/** Bambu Studio's filament_map counts extruders from 1; this maps the printer's (MQTT) index onto it. */
export const BAMBU_FILAMENT_MAP = { 0: "2", 1: "1" };

const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v]);

/** How many nozzles a machine preset has. */
export const nozzleCountOf = (machineConfig) => asList(machineConfig?.nozzle_diameter).length || 1;

/**
 * What a slice needs to honour the chosen nozzle:
 *   filaments  the list to load: for Orca padded so slot extruder+1 exists;
 *   slot       the filament slot every object takes (its `extruder` metadata);
 *   overrides  extra process keys;
 *   plate      plate-level settings for the input 3MF (Bambu Studio's manual filament map).
 * Unchanged when nothing is chosen or the machine has one nozzle.
 */
export function extruderPlan({ extruder, filaments, machineConfig, engine }) {
  const none = { filaments, slot: 1, overrides: {}, plate: null };
  if (extruder === null || extruder === undefined) return none;
  const index = Number(extruder);
  const count = nozzleCountOf(machineConfig);
  if (!Number.isInteger(index) || index < 0 || count < 2) return none;
  if (index >= count) throw Object.assign(new Error(`This printer has no nozzle ${index + 1}`), { status: 400 });
  if (engine === "orca") {
    // Slot N must exist: repeat the plate's filament so the one it uses is the Nth.
    const padded = Array.from({ length: index + 1 }, (_, i) => filaments[i] ?? filaments[0]);
    return { filaments: padded, slot: index + 1, overrides: {}, plate: null };
  }
  // Bambu Studio keeps the map per plate (model_settings.config), which wins over the process preset.
  return { filaments, slot: 1, overrides: {}, plate: { filament_map_mode: "Manual", filament_maps: BAMBU_FILAMENT_MAP[index] ?? "1" } };
}
