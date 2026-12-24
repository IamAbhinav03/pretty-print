/*
 * Calendar days as "YYYY-MM-DD" text, read in this computer's own time zone,
 * so a day never slides to the one before at midnight UTC. Weeks start on
 * Monday, as the History charts do.
 */

export type Day = string;

const pad = (n: number) => String(n).padStart(2, "0");

export const isDay = (v: unknown): v is Day => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toDate(v).getTime());

/** Noon, so a daylight-saving jump never moves it to another day. */
export const toDate = (day: Day) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12);
};

export const dayOf = (date: Date): Day => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const today = (): Day => dayOf(new Date());

export function addDays(day: Day, n: number): Day {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return dayOf(d);
}

/** The same day n months on, kept inside the month: 31 Jan + 1 month is 28 (or 29) Feb. */
export function addMonths(day: Day, n: number): Day {
  const d = toDate(day);
  const want = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(want, last));
  return dayOf(d);
}

/** "YYYY-MM-DD" sorts as text. */
export const clampDay = (day: Day, min?: Day | null, max?: Day | null): Day => (min && day < min ? min : max && day > max ? max : day);

export const monthKey = (day: Day) => day.slice(0, 7);

/** Six weeks of days, Monday first, covering the month of `day`; days of the months around it fill the edges. */
export function monthGrid(day: Day): Day[] {
  const first = toDate(`${monthKey(day)}-01`);
  const back = (first.getDay() + 6) % 7; // Monday = 0
  const start = addDays(dayOf(first), -back);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** Monday of the week `day` is in. */
export const weekStart = (day: Day) => addDays(day, -((toDate(day).getDay() + 6) % 7));

export const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export const monthName = (day: Day, style: "long" | "short" = "long") => toDate(day).toLocaleDateString([], { month: style });

/** "24 Dec 2026", in this computer's way of writing dates. */
export const longDay = (day: Day) => toDate(day).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });

/** For screen readers: "Thursday, 24 December 2026". */
export const spokenDay = (day: Day) => toDate(day).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" });
