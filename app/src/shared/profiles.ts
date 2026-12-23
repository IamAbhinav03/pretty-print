/**
 * A printer's own filament and process profiles: the contract between the
 * server (routes/profiles.ts) and the printer page.
 *
 * A profile is a stock slicer preset (`base`) plus the keys the admin changed
 * (`overrides`). A filament profile has colours; a colour's overrides replace
 * the profile's for that colour only. When slicing:
 *   stock preset  <  profile overrides  <  colour overrides  (<  plate settings, process only)
 *
 * Printers synced together share one profile group per kind, so they see the
 * same list. A printer with no profiles of a kind falls back to every stock
 * preset that fits its machine, as before.
 *
 * Values are as the slicer's JSON says them: a string, or an array of strings
 * for per-extruder / per-variant keys (e.g. nozzle_temperature: ["220"]).
 */
export type ProfileKind = "filament" | "process";

export type ProfileValue = string | string[];
export type Overrides = Record<string, ProfileValue>;

export type ProfileColourView = {
  id: string;
  /** A palette colour id from shared/filaments.ts ("black", "red"…), or a custom colour's hex ("#1A2B3C"). */
  colourId: string;
  /** A custom colour's own words ("Galaxy Black"), if given. Label: name ?? palette name ?? the hex. */
  name: string | null;
  /**
   * A gradient colour's stops, left to right (silk dual-colour, rainbow): 2 to
   * 4 "#RRGGBB". Its colourId is the first stop, so matching sees that one.
   * Null for a solid colour.
   */
  stops: string[] | null;
  overrides: Overrides;
};

export type ProfileView = {
  id: string;
  kind: ProfileKind;
  /** Unique within its group. Plates store this name as their filament/process preset. */
  name: string;
  /** The stock slicer preset it is built on. */
  base: string;
  overrides: Overrides;
  /** Filament profiles: the material, "PLA", "PETG"… (from the stock preset). Null for processes. */
  filamentType: string | null;
  /** Process profiles: the one new plates start with. Always false for filaments. */
  isDefault: boolean;
  /** Kept off the plate builder's lists ("Hide from the slicer list"). Never the default process. */
  hidden: boolean;
  /** Filament profiles only; empty for processes. */
  colours: ProfileColourView[];
};

/** Who shares one profile list. */
export type ProfileGroupView = {
  id: string;
  printers: Array<{ code: string; name: string }>;
};

/** How a loaded tray was matched to a profile. */
export type TrayMatch = {
  profileId: string;
  profileName: string;
  /** Null when the profile has no colour close enough: the profile's own values are used. */
  colourId: string | null;
  /** picked: an admin chose it for this tray; id: the tray's filament id matched; type: material and nearest colour. */
  how: "picked" | "id" | "type";
};

export type TrayView = {
  /** Bambu's tray number as the send step uses it (AMS unit * 4 + slot; 254 the external spool). */
  tray: number;
  /** "AMS 1 · 2", "Spool". */
  label: string;
  type: string | null;
  colourHex: string | null;
  /** A multicolour spool's colours, as the AMS reports them (2 or more); null for one colour. */
  colourStops: string[] | null;
  /** Which nozzle or toolhead it feeds, the printer's own index (H2: 0 right, 1 left; U1: the toolhead). */
  extruder: number | null;
  infoIdx: string | null;
  match: TrayMatch | null;
};

/** GET /api/printers/:code/profiles */
export type PrinterProfiles = {
  printerCode: string;
  /** False for links that cannot say what is loaded (Moonraker, PrusaLink, none): plates must pick a profile and colour. */
  reportsFilament: boolean;
  filamentGroup: ProfileGroupView;
  processGroup: ProfileGroupView;
  filaments: ProfileView[];
  processes: ProfileView[];
  /** Live trays with what each matched; empty when offline or not reporting. */
  trays: TrayView[];
};

/** GET /api/printers/:code/profiles/stock: the stock presets that fit this printer, to add from. */
export type StockPresets = {
  filaments: Array<{ name: string; filamentType: string | null; mine: boolean }>;
  processes: Array<{ name: string; layerHeight: string | null; mine: boolean }>;
};

/** GET /api/printers/:code/profiles/resolve?kind=&base= : every key the stock preset sets, inheritance resolved. */
export type ResolvedPreset = { base: string; values: Overrides };

/** PUT /api/printers/:code/profiles/sync */
export type SyncInput = { kind: ProfileKind; printers: string[] };

/**
 * Routes, all admin-only, under /api/printers/:code/profiles:
 *   GET    /                         PrinterProfiles
 *   GET    /stock                    StockPresets
 *   GET    /resolve?kind=&base=      ResolvedPreset
 *   POST   /                         { kind, base, name? }               → ProfileView   (add from stock)
 *   POST   /:id/duplicate            { name? }                           → ProfileView   ("Name (copy)")
 *   PATCH  /:id                      { name?, overrides?, isDefault?, hidden? } → ProfileView  (409 hiding the default process)
 *   DELETE /:id                                                          → { ok: true }
 *   POST   /:id/colours              { colourId, name?, stops?, overrides? } → ProfileColourView  (colourId: palette id or "#RRGGBB"; with stops, the first stop)
 *   PATCH  /colours/:colourRowId     { colourId?, name?, stops?, overrides? } → ProfileColourView  (stops: null makes it solid)
 *   DELETE /colours/:colourRowId                                         → { ok: true }
 *   PUT    /sync                     SyncInput (other printer codes)     → PrinterProfiles
 *   PUT    /trays/:tray              { profileId, colourId } | { clear: true } → PrinterProfiles
 * Every change announces "printers" so pages and plate options refresh.
 */
export const PROFILE_ROUTES = "/printers/:code/profiles" as const;
