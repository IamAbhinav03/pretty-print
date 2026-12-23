import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Bambu Studio presets come in chains: a preset names its parent in
 * `inherits` and pulls template fragments (start G-code, per-variant arrays)
 * in with `include`. The CLI only accepts *complete* presets, so this module
 * resolves a preset by name — system ones from the bundled BBL profiles, the
 * owner's own from /presets — and writes the merged result to disk.
 *
 * Merge order, weakest first: parent chain → included templates → own keys.
 */

const BBL_ROOT = process.env.BBL_PROFILES ?? "/opt/bambu-studio/resources/profiles";
const ORCA_ROOT = process.env.ORCA_PROFILES ?? "/opt/orca-profiles";
const USER_ROOT = process.env.USER_PRESETS ?? "/presets";
const CACHE_DIR = path.join(process.env.DATA_DIR ?? "/data", "cache", "presets");

/** Bambu Lab printers slice with Bambu Studio; every other brand with OrcaSlicer. */
export const ENGINES = ["bambu", "orca"];
/** Orca's generic filaments, offered for every Orca printer. */
const LIBRARY = "OrcaFilamentLibrary";

/** The printer models the old screens drive, until every printer comes from the catalogue. */
export const PRINTER_MODELS = ["Bambu Lab H2C", "Bambu Lab P2S"];

const KINDS = ["machine", "process", "filament"];

const indexes = new Map();

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function asList(value) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

/** The vendors an engine reads: BBL for Bambu Studio, every vendor file shipped for Orca. */
function vendorsOf(engine) {
  if (engine === "bambu") return [{ root: BBL_ROOT, vendor: "BBL" }];
  if (!fs.existsSync(ORCA_ROOT)) return [];
  return fs
    .readdirSync(ORCA_ROOT)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ root: ORCA_ROOT, vendor: f.slice(0, -5) }));
}

/**
 * name → entry, globally and per vendor. Base presets ("fdm_machine_common")
 * repeat across Orca's vendors, so a parent is looked up in its child's
 * vendor first; presets people pick have unique names.
 */
function buildIndex(engine) {
  const byName = new Map();
  const byVendor = new Map();
  const add = (name, entry) => {
    if (!byVendor.has(entry.vendor)) byVendor.set(entry.vendor, new Map());
    byVendor.get(entry.vendor).set(name, entry);
    if (!byName.has(name) || entry.origin === "user") byName.set(name, entry);
  };
  for (const { root, vendor } of vendorsOf(engine)) {
    const file = path.join(root, `${vendor}.json`);
    if (!fs.existsSync(file)) continue;
    const list = readJson(file);
    for (const key of ["machine_model_list", "machine_list", "process_list", "filament_list"]) {
      for (const entry of list[key] ?? []) {
        add(entry.name, { file: path.join(root, vendor, entry.sub_path), origin: "system", vendor, engine, kind: key === "machine_model_list" ? "machine_model" : undefined });
      }
    }
  }
  // The owner's own Bambu Studio presets. A user preset of the same name shadows the system one, as in the app.
  if (engine === "bambu") {
    for (const kind of KINDS) {
      const dir = path.join(USER_ROOT, kind);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith(".json")) continue;
        const full = path.join(dir, file);
        const { name } = readJson(full);
        if (name) add(name, { file: full, origin: "user", kind, vendor: "BBL", engine });
      }
    }
  }
  return { byName, byVendor };
}

function getIndex(engine = "bambu") {
  if (!ENGINES.includes(engine)) throw Object.assign(new Error(`Unknown slicer "${engine}"`), { status: 400 });
  if (!indexes.has(engine)) indexes.set(engine, buildIndex(engine));
  return indexes.get(engine);
}

function findEntry(name, engine, vendor) {
  const index = getIndex(engine);
  return (vendor && index.byVendor.get(vendor)?.get(name)) ?? index.byVendor.get(LIBRARY)?.get(name) ?? index.byName.get(name);
}

/** Forget the index, e.g. after presets on disk changed. */
export function reloadPresets() {
  indexes.clear();
  catalogue = undefined;
  compatible.clear();
}

/** The merged, standalone config for a preset name. */
export function resolvePreset(name, engine = "bambu", vendor = undefined, seen = new Set()) {
  if (seen.has(name)) throw new Error(`Preset inheritance loops at "${name}"`);
  const entry = findEntry(name, engine, vendor);
  if (!entry) throw new Error(`Unknown preset "${name}"`);
  const chain = new Set(seen).add(name);

  const own = readJson(entry.file);
  const base = own.inherits ? resolvePreset(own.inherits, engine, entry.vendor, chain) : {};
  let included = {};
  for (const template of asList(own.include)) {
    included = { ...included, ...resolvePreset(template, engine, entry.vendor, chain) };
  }

  const merged = { ...base, ...included, ...own };
  delete merged.inherits;
  delete merged.include;
  // Bambu Studio saves user presets without `type` — it knows the kind from
  // the folder. The CLI does not, and refuses a file with no type.
  if (!merged.type && entry.kind) merged.type = entry.kind;
  return merged;
}

/**
 * Write the resolved preset where the CLI can read it and return the path.
 * Named by a digest of the content, so an unchanged preset is written once.
 */
export function materializePreset(name, overrides = {}, engine = "bambu") {
  const config = { ...resolvePreset(name, engine), ...overrides };
  const body = JSON.stringify(config, null, 2);
  const digest = crypto.createHash("sha256").update(body).digest("hex").slice(0, 16);
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, `${digest}.json`);
  if (!fs.existsSync(file)) fs.writeFileSync(file, body);
  return file;
}

function summary(name, entry) {
  const config = resolvePreset(name, entry.engine, entry.vendor);
  return {
    name,
    origin: entry.origin,
    type: config.type,
    printerModel: config.printer_model,
    nozzle: asList(config.nozzle_diameter)[0],
    compatiblePrinters: asList(config.compatible_printers),
    filamentType: asList(config.filament_type)[0],
    filamentColour: asList(config.default_filament_colour)[0] || undefined,
    layerHeight: config.layer_height,
    defaultProcess: config.default_print_profile,
    defaultFilament: asList(config.default_filament_profile)[0],
  };
}

/**
 * Every instantiable preset for the portal's printers: machines of those
 * models, and processes and filaments compatible with at least one of them.
 */
export function listPresets() {
  const machines = [];
  const processes = [];
  const filaments = [];
  const machineNames = new Set();

  for (const [name, entry] of getIndex("bambu").byName) {
    let own;
    try {
      own = readJson(entry.file);
    } catch {
      continue;
    }
    if (own.instantiation === "false") continue;
    if (entry.origin === "system" && own.instantiation !== "true") continue;
    const type = own.type ?? entry.kind;
    if (type !== "machine") continue;
    const resolved = summary(name, entry);
    if (PRINTER_MODELS.includes(resolved.printerModel)) {
      machines.push(resolved);
      machineNames.add(name);
    }
  }

  for (const [name, entry] of getIndex("bambu").byName) {
    let own;
    try {
      own = readJson(entry.file);
    } catch {
      continue;
    }
    const type = own.type ?? entry.kind;
    if (type !== "process" && type !== "filament") continue;
    if (own.instantiation === "false") continue;
    if (entry.origin === "system" && own.instantiation !== "true") continue;
    let resolved;
    try {
      resolved = summary(name, entry);
    } catch {
      continue;
    }
    const fits = resolved.compatiblePrinters.some((p) => machineNames.has(p));
    if (!fits) continue;
    (type === "process" ? processes : filaments).push(resolved);
  }

  const byName = (a, b) => a.name.localeCompare(b.name);
  return {
    machines: machines.sort(byName),
    processes: processes.sort(byName),
    filaments: filaments.sort(byName),
  };
}

/* ---------- which presets go with which printer ---------- */

/**
 * Orca's compatible_printers_condition, for the forms its profiles use:
 * `key=~/re/`, `key!~/re/`, `key[0]==0.4` (also != < > <= >=), a bare key
 * read as a flag, joined by `and`/`or`, with `not` and brackets. Anything it
 * cannot read counts as a match, so a preset is never hidden by mistake.
 */
export function matchesCondition(condition, config) {
  const tokens = String(condition).match(/\s*(\/(?:\\.|[^/])*\/|"[^"]*"|=~|!~|==|!=|<=|>=|<|>|\(|\)|\[|\]|[A-Za-z_][\w]*|-?\d+(?:\.\d+)?)/g);
  if (!tokens) return true;
  const list = tokens.map((t) => t.trim());
  let at = 0;
  const peek = () => list[at];
  const take = () => list[at++];
  const value = () => {
    const t = take();
    if (t === undefined) throw new Error("end");
    if (/^-?\d/.test(t)) return Number(t);
    if (t.startsWith('"')) return t.slice(1, -1);
    if (t.startsWith("/")) return new RegExp(t.slice(1, -1));
    if (t === "true" || t === "false") return t === "true";
    let v = config[t];
    if (peek() === "[") {
      take();
      const i = Number(take());
      take();
      v = asList(v)[i];
    } else if (Array.isArray(v)) v = v[0];
    return v;
  };
  const truthy = (v) => v === true || v === "1" || v === 1 || v === "true";
  const compare = () => {
    if (peek() === "(") {
      take();
      const v = or();
      take();
      return v;
    }
    if (peek() === "not") {
      take();
      return !compare();
    }
    const left = value();
    const op = peek();
    if (!["=~", "!~", "==", "!=", "<", ">", "<=", ">="].includes(op)) return truthy(left);
    take();
    const right = value();
    if (op === "=~" || op === "!~") {
      const hit = right instanceof RegExp && right.test(String(left ?? ""));
      return op === "=~" ? hit : !hit;
    }
    const [a, b] = typeof right === "number" ? [Number(left), right] : [String(left ?? ""), String(right)];
    return op === "==" ? a == b : op === "!=" ? a != b : op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b;
  };
  const and = () => {
    let v = compare();
    while (peek() === "and") {
      take();
      v = compare() && v;
    }
    return v;
  };
  const or = () => {
    let v = and();
    while (peek() === "or") {
      take();
      v = and() || v;
    }
    return v;
  };
  try {
    return Boolean(or());
  } catch {
    return true;
  }
}

/** The process keys the app's plain print settings come from (see toBambuOverrides). */
const SETTING_KEYS = [
  "wall_loops",
  "top_shell_layers",
  "bottom_shell_layers",
  "sparse_infill_density",
  "sparse_infill_pattern",
  "enable_support",
  "support_type",
  "support_threshold_angle",
  "support_on_build_plate_only",
  "brim_type",
  "brim_width",
  "raft_layers",
];

/** What a resolved process preset says for those keys, as plain strings. Keys it does not have are left out. */
function settingValues(resolved) {
  const out = {};
  for (const key of SETTING_KEYS) {
    const v = asList(resolved[key])[0];
    if (v !== undefined && v !== null && String(v) !== "") out[key] = String(v);
  }
  return out;
}

/** Whether a process or filament preset goes with a machine, as the slicers decide. */
function fits(own, resolved, machineName, machineConfig) {
  const list = asList(resolved.compatible_printers);
  if (list.length) return list.includes(machineName);
  const condition = own.compatible_printers_condition ?? resolved.compatible_printers_condition;
  return condition ? matchesCondition(condition, machineConfig) : true;
}

const compatible = new Map();

/**
 * The processes and filaments for one machine preset: its own vendor's, the
 * owner's own (Bambu), and Orca's generic library (Orca).
 */
export function presetsFor(machine, engine = "bambu") {
  const key = `${engine}:${machine}`;
  if (compatible.has(key)) return compatible.get(key);
  const entry = findEntry(machine, engine);
  if (!entry) throw Object.assign(new Error(`Unknown printer preset "${machine}"`), { status: 404 });
  const machineConfig = resolvePreset(machine, engine);
  const processes = [];
  const filaments = [];
  const index = getIndex(engine);
  for (const vendor of [entry.vendor, LIBRARY]) {
    for (const [name, e] of index.byVendor.get(vendor) ?? []) {
      let own;
      try {
        own = readJson(e.file);
      } catch {
        continue;
      }
      const type = own.type ?? e.kind;
      if (type !== "process" && type !== "filament") continue;
      if (own.instantiation === "false") continue;
      if (e.origin === "system" && own.instantiation !== "true") continue;
      let resolved;
      try {
        resolved = resolvePreset(name, engine, e.vendor);
      } catch {
        continue;
      }
      if (!fits(own, resolved, machine, machineConfig)) continue;
      const item = {
        name,
        origin: e.origin,
        layerHeight: resolved.layer_height,
        filamentType: asList(resolved.filament_type)[0],
        filamentColour: asList(resolved.default_filament_colour)[0] || undefined,
        // Processes only: what the preset says for the plate builder's plain settings.
        ...(type === "process" ? { values: settingValues(resolved) } : {}),
      };
      (type === "process" ? processes : filaments).push(item);
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name);
  const result = {
    machine,
    engine,
    defaultProcess: machineConfig.default_print_profile,
    defaultFilament: asList(machineConfig.default_filament_profile)[0],
    processes: processes.sort(byName),
    filaments: filaments.sort(byName),
  };
  compatible.set(key, result);
  return result;
}

/* ---------- the catalogue: every printer that can be added ---------- */

/** The brands offered, and which of a vendor's models count. Elegoo is left out on purpose. */
const BRANDS = [
  { engine: "bambu", vendor: "BBL", brand: "Bambu Lab", models: () => true },
  { engine: "orca", vendor: "Prusa", brand: "Prusa", models: () => true },
  { engine: "orca", vendor: "Snapmaker", brand: "Snapmaker", models: () => true },
  { engine: "orca", vendor: "Voron", brand: "Voron", models: () => true },
  { engine: "orca", vendor: "Creality", brand: "Creality", models: (m) => /ender/i.test(m) },
  { engine: "orca", vendor: "Custom", brand: "Custom", models: (m) => m === "Generic Klipper Printer", rename: () => "Custom Klipper printer" },
];

/** "0x0", "350x0", … → the box they span. */
function boxOf(points) {
  const xy = asList(points).map((p) => String(p).split("x").map(Number));
  if (!xy.length || xy.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) return null;
  const xs = xy.map(([x]) => x);
  const ys = xy.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function bedOf(config) {
  const area = boxOf(config.printable_area) ?? [0, 0, 256, 256];
  const rects = (v) => {
    const all = asList(v).map((p) => String(p).split("x").map(Number));
    // Exclude areas come as one flat polygon list; four points make a rectangle.
    const out = [];
    for (let i = 0; i + 3 < all.length; i += 4) {
      const box = boxOf(all.slice(i, i + 4).map(([x, y]) => `${x}x${y}`));
      if (box && box[2] > box[0] && box[3] > box[1]) out.push(box);
    }
    return out;
  };
  const bed = {
    width: area[2] - area[0],
    depth: area[3] - area[1],
    height: Number(config.printable_height) || 250,
    origin: [area[0], area[1]],
    excludeAreas: rects(config.bed_exclude_area),
    keepClearAreas: rects(config.wrapping_exclude_area),
  };
  const reach = extruderAreasOf(config, [area[0], area[1]]);
  return reach ? { ...bed, extruderAreas: reach } : bed;
}

/**
 * Where each nozzle can print, on a printer with several whose preset says so
 * (Bambu's H2 series: extruder_printable_area, one "x,y" polygon per extruder,
 * and extruder_printable_height). The preset counts extruders its own way
 * (filament_map: 0 is the H2's left nozzle); physical_extruder_map turns that
 * into the printer's own numbering (0 right, 1 left), the one the app uses.
 * Points are moved so the plate starts at (0, 0). Null when there is nothing to say.
 */
export function extruderAreasOf(config, origin = [0, 0]) {
  const areas = asList(config.extruder_printable_area);
  if (areas.length < 2) return null;
  const heights = asList(config.extruder_printable_height);
  const physical = asList(config.physical_extruder_map);
  const out = [];
  for (const [i, text] of areas.entries()) {
    const polygon = String(text)
      .split(",")
      .map((p) => p.split("x").map(Number))
      .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
      .map(([x, y]) => [x - origin[0], y - origin[1]]);
    if (polygon.length < 3) return null;
    const index = physical.length === areas.length && Number.isInteger(Number(physical[i])) ? Number(physical[i]) : i;
    const height = Number(heights[i]);
    out.push({ index, polygon, height: Number.isFinite(height) && height > 0 ? height : null });
  }
  return out.sort((a, b) => a.index - b.index);
}

let catalogue;

/**
 * Every printer model that can be added, grouped by brand, each with its
 * nozzle sizes (one machine preset each), bed and default process.
 */
export function listCatalogue() {
  if (catalogue) return catalogue;
  const models = new Map();
  for (const brand of BRANDS) {
    let index;
    try {
      index = getIndex(brand.engine);
    } catch {
      continue;
    }
    for (const [name, entry] of index.byVendor.get(brand.vendor) ?? []) {
      if (entry.origin !== "system") continue;
      let own;
      try {
        own = readJson(entry.file);
      } catch {
        continue;
      }
      if (own.type !== "machine" || own.instantiation !== "true") continue;
      let config;
      try {
        config = resolvePreset(name, brand.engine, brand.vendor);
      } catch {
        continue;
      }
      const model = config.printer_model;
      if (!model || !brand.models(model)) continue;
      const key = `${brand.engine}:${model}`;
      if (!models.has(key)) {
        models.set(key, { engine: brand.engine, vendor: brand.vendor, brand: brand.brand, model: brand.rename?.(model) ?? model, profileModel: model, nozzles: [] });
      }
      models.get(key).nozzles.push({
        nozzle: String(asList(config.nozzle_diameter)[0] ?? "0.4"),
        machine: name,
        extruders: asList(config.nozzle_diameter).length || 1,
        defaultProcess: config.default_print_profile ?? null,
        bed: bedOf(config),
        flavor: config.gcode_flavor ?? null,
        hostType: config.host_type ?? null,
      });
    }
  }
  const order = BRANDS.map((b) => b.brand);
  catalogue = [...models.values()]
    .map((m) => ({ ...m, nozzles: m.nozzles.sort((a, b) => Number(a.nozzle) - Number(b.nozzle) || a.machine.localeCompare(b.machine)) }))
    .sort((a, b) => order.indexOf(a.brand) - order.indexOf(b.brand) || a.model.localeCompare(b.model, undefined, { numeric: true }));
  return catalogue;
}
