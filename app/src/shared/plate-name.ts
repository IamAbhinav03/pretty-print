/**
 * Plate names: what admins call a plate, shown above its code. New plates
 * start "Untitled". Names are unique: one already taken gets " (1)", " (2)"…
 * The server picks the final name (server/plates.ts holds the lookup); this
 * is the part with no database in it.
 */

export const DEFAULT_PLATE_NAME = "Untitled";
export const PLATE_NAME_MAX = 80;

/** What someone typed, tidied: spaces squeezed, cut to length. Blank or missing: "Untitled". */
export function tidyPlateName(name: string | null | undefined): string {
  const tidy = (name ?? "").replace(/\s+/g, " ").trim().slice(0, PLATE_NAME_MAX).trim();
  return tidy || DEFAULT_PLATE_NAME;
}

/** "Untitled (2)" → "Untitled": the name a numbered copy was made from. */
export function stemOf(name: string): string {
  return name.replace(/ \(\d{1,4}\)$/, "") || name;
}

/**
 * A name none of `taken` has: the one asked for if it is free, otherwise
 * "<name> (1)", "<name> (2)"…, the first that is free. Case does not count,
 * so "untitled" is taken by "Untitled". A numbered name counts from its stem:
 * "Untitled (1)" taken gives "Untitled (2)", not "Untitled (1) (1)".
 */
export function uniqueName(wanted: string, taken: Iterable<string>): string {
  const used = new Set<string>();
  for (const name of taken) used.add(name.toLowerCase());
  if (!used.has(wanted.toLowerCase())) return wanted;
  const stem = stemOf(wanted);
  for (let k = 1; ; k += 1) {
    const next = `${stem} (${k})`;
    if (!used.has(next.toLowerCase())) return next;
  }
}

/**
 * Names for several plates made at once, in order: each unique against
 * `taken` and against the ones before it. ["", "", "Hooks"] with "Untitled"
 * taken gives "Untitled (1)", "Untitled (2)", "Hooks".
 */
export function uniqueNames(wanted: ReadonlyArray<string | null | undefined>, taken: Iterable<string>): string[] {
  const used = [...taken];
  return wanted.map((name) => {
    const unique = uniqueName(tidyPlateName(name), used);
    used.push(unique);
    return unique;
  });
}
