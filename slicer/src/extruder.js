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
 *   machine    keys to change on the machine preset: the size of each nozzle as the printer reports it,
 *              when they are not all one size (see nozzleSizesOverride).
 * Unchanged when nothing is chosen or the machine has one nozzle.
 */
export function extruderPlan({ extruder, filaments, machineConfig, engine, nozzles }) {
  const machine = nozzleSizesOverride(machineConfig, nozzles, engine);
  const none = { filaments, slot: 1, overrides: {}, plate: null, machine };
  if (extruder === null || extruder === undefined) return none;
  const index = Number(extruder);
  const count = nozzleCountOf(machineConfig);
  if (!Number.isInteger(index) || index < 0 || count < 2) return none;
  if (index >= count) throw Object.assign(new Error(`This printer has no nozzle ${index + 1}`), { status: 400 });
  if (engine === "orca") {
    // Slot N must exist: repeat the plate's filament so the one it uses is the Nth.
    const padded = Array.from({ length: index + 1 }, (_, i) => filaments[i] ?? filaments[0]);
    return { filaments: padded, slot: index + 1, overrides: {}, plate: null, machine };
  }
  // Bambu Studio keeps the map per plate (model_settings.config), which wins over the process preset.
  return { filaments, slot: 1, overrides: {}, plate: { filament_map_mode: "Manual", filament_maps: BAMBU_FILAMENT_MAP[index] ?? "1" }, machine };
}

/**
 * Mixed nozzle sizes (an H2C with 0.4 mm on the right and 0.6 mm on the left):
 * Bambu Studio 2.x takes one size per extruder in the machine preset's
 * nozzle_diameter, as it does once synced with the printer, and writes both in
 * the sliced file ("0.6,0.4"), so the printer sees what is really fitted. The
 * machine preset itself is the plate's size (its own process and line widths);
 * only the list changes. `nozzles` is per printer index (H2: 0 right, 1 left);
 * the preset lists them in its own order, which physical_extruder_map gives.
 * Only for Bambu Studio, only when every nozzle reported a size and they differ.
 */
export function nozzleSizesOverride(machineConfig, nozzles, engine) {
  if (engine === "orca" || !Array.isArray(nozzles)) return {};
  const count = nozzleCountOf(machineConfig);
  const sizes = nozzles.map(Number);
  if (count < 2 || sizes.length !== count || sizes.some((n) => !Number.isFinite(n) || n <= 0)) return {};
  if (sizes.every((n) => n === sizes[0])) return {};
  const physical = asList(machineConfig?.physical_extruder_map).map(Number);
  const order = physical.length === count && physical.every((n) => Number.isInteger(n) && n >= 0 && n < count) ? physical : sizes.map((_, i) => i);
  return { nozzle_diameter: order.map((p) => String(sizes[p])) };
}
