/** Small display helpers shared by server and client components. */

export function formatGrams(grams: number | null | undefined): string {
  if (grams == null || !Number.isFinite(grams)) return "—";
  if (grams >= 1000) return `${(grams / 1000).toFixed(2)} kg`;
  return `${grams < 10 ? grams.toFixed(1) : Math.round(grams)} g`;
}

/** 4210 → "1 h 10 min"; 840 → "14 min"; 30 → "under a minute". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "under a minute";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function formatSize(size: { x: number; y: number; z: number } | null | undefined): string {
  if (!size) return "size unknown";
  const r = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
  return `${r(size.x)} × ${r(size.y)} × ${r(size.z)} mm`;
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

export function relativeTime(date: Date | string, now = new Date()): string {
  const then = typeof date === "string" ? new Date(date) : date;
  const diff = (then.getTime() - now.getTime()) / 1000;
  if (Math.abs(diff) < 60) return "just now";
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, secs] of UNITS) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
  }
  return "just now";
}

/** 1 becomes "Next in line", 2 becomes "2nd in line". */
export function placeInLine(place: number) {
  if (place === 1) return "Next in line";
  const tens = place % 100;
  const end = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th");
  return `${place}${end} in line`;
}

export const copies = (count: number) => (count === 1 ? "1 copy" : `${count} copies`);
