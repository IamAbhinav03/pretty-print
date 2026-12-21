/** Millimetres for people: whole numbers from 100 up, one decimal below, no trailing ".0". */
export function formatMm(value: number): string {
  if (!Number.isFinite(value)) return "–";
  const rounded = Math.abs(value) >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/** "78 × 40 × 22 mm" */
export function formatSize([x, y, z]: [number, number, number]): string {
  return `${formatMm(x)} × ${formatMm(y)} × ${formatMm(z)} mm`;
}
