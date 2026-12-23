/**
 * Matching what a printer says is in a tray to the printer's own filament
 * profiles, and the nearest of a profile's colours. Pure: no database.
 */
import { FILAMENTS } from "@shared/filaments";
import type { TrayMatch } from "@shared/profiles";

/** What a tray match needs to know of a profile. */
export type MatchProfile = {
  id: string;
  name: string;
  filamentType: string | null;
  /** The stock preset's filament_id, e.g. "GFA00". */
  filamentId: string | null;
  colours: Array<{ colourId: string }>;
};

export type MatchTray = { type: string | null; colour: string | null; infoIdx: string | null };

export type TrayPick = { profileId: string; colourId: string | null };

const HEX = new Map<string, string>(FILAMENTS.flatMap((f) => f.colours.map((c) => [c.id, c.hex] as const)));

/** A colour id's hex from shared/filaments, or null when unknown. */
export const colourHex = (id: string): string | null => HEX.get(id) ?? null;
export const isKnownColour = (id: string) => HEX.has(id);

/** Past this RGB distance (of 441 at most) two colours are not "the same colour". */
export const COLOUR_REACH = 110;

function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colourDistance(a: string, b: string): number | null {
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return null;
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** The colour of `colourIds` nearest to `hex`, or null when none is within reach. */
export function nearestColour(hex: string | null, colourIds: string[]): { colourId: string; distance: number } | null {
  if (!hex) return null;
  let best: { colourId: string; distance: number } | null = null;
  for (const id of colourIds) {
    const own = colourHex(id);
    const d = own ? colourDistance(hex, own) : null;
    if (d !== null && (!best || d < best.distance)) best = { colourId: id, distance: d };
  }
  return best && best.distance <= COLOUR_REACH ? best : null;
}

const same = (a: string | null | undefined, b: string | null | undefined) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

/**
 * What a tray holds, as a profile: the admin's pick; else the profile whose
 * filament id is the tray's; else one of the tray's material. With several
 * candidates the one with a colour nearest the tray's wins (else the first).
 */
export function matchTray(tray: MatchTray, profiles: MatchProfile[], pick: TrayPick | null = null): TrayMatch | null {
  if (pick) {
    const profile = profiles.find((p) => p.id === pick.profileId);
    if (profile) return { profileId: profile.id, profileName: profile.name, colourId: pick.colourId, how: "picked" };
  }
  const byId = tray.infoIdx ? profiles.filter((p) => same(p.filamentId, tray.infoIdx)) : [];
  const how = byId.length ? "id" : "type";
  const candidates = byId.length ? byId : tray.type ? profiles.filter((p) => same(p.filamentType, tray.type)) : [];
  if (candidates.length === 0) return null;
  let chosen = candidates[0]!;
  let colour = nearestColour(tray.colour, chosen.colours.map((c) => c.colourId));
  for (const p of candidates.slice(1)) {
    const near = nearestColour(tray.colour, p.colours.map((c) => c.colourId));
    if (near && (!colour || near.distance < colour.distance)) {
      chosen = p;
      colour = near;
    }
  }
  return { profileId: chosen.id, profileName: chosen.name, colourId: colour?.colourId ?? null, how };
}

/** "AMS 1 · 2", "AMS HT 1", "Spool". */
export function trayLabel(tray: { index: number; unit: number; slot: number }): string {
  if (tray.unit < 0) return "Spool";
  if (tray.unit >= 128) return `AMS HT ${tray.unit - 127}`;
  return `AMS ${tray.unit + 1} · ${tray.slot + 1}`;
}
