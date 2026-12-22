import type { PartView } from "@shared/api";

/*
 * Copy numbers on the plate builder. Every copy of a part on the builder has
 * a number n: the job's own copies are 1…quantity, and extra copies (reprints,
 * beyond what the job asked for) are numbered after the quantity. The server
 * is told how many of each part's copies are extra; they need no waiting
 * copies and never count towards the job.
 */

/** A copy numbered past its part's quantity is an extra one. */
export const isExtra = (n: number, quantity: number) => n > quantity;

/** The copy numbers of a part still waiting (its copies list puts them last). */
export function waitingNumbers(part: Pick<PartView, "copies" | "counts" | "quantity">): number[] {
  const listed = part.copies.flatMap((c, i) => (c.state === "waiting" ? [i + 1] : []));
  if (listed.length || part.counts.waiting === 0) return listed;
  return Array.from({ length: part.counts.waiting }, (_, k) => part.quantity - part.counts.waiting + k + 1);
}

/** `count` new extra copy numbers for a part: after its quantity, skipping any already taken. */
export function extraNumbers(quantity: number, taken: Iterable<number>, count: number): number[] {
  const used = new Set(taken);
  const out: number[] = [];
  for (let n = quantity + 1; out.length < count; n += 1) if (!used.has(n)) out.push(n);
  return out;
}

/** A part's copies in the order the server takes them: the job's own first, then the extra ones, and how many are extra. */
export function orderCopies<C extends { n: number }>(copies: readonly C[], quantity: number): { ordered: C[]; extras: number } {
  const own = copies.filter((c) => !isExtra(c.n, quantity));
  const extra = copies.filter((c) => isExtra(c.n, quantity));
  return { ordered: [...own, ...extra], extras: extra.length };
}

/**
 * Copy numbers for a plate's objects, to edit it. A copy the job's list knows
 * keeps its place in that list. One the list does not know (a failed plate's:
 * those went back to waiting) takes a waiting number. Extra copies, and any
 * the job has no waiting copy left for, are numbered after the quantity.
 *
 * `listed` is the object code of each of the part's copies, in order (null
 * while it waits); `waiting` is the numbers still waiting.
 */
export function editNumbers(quantity: number, objects: ReadonlyArray<{ code: string; extra: boolean }>, listed: ReadonlyArray<string | null>, waiting: readonly number[]): number[] {
  const used = new Set<number>();
  const spare = [...waiting];
  const take = (n: number) => (used.add(n), n);
  const own = objects.map((o) => {
    if (o.extra) return null;
    const i = listed.indexOf(o.code);
    if (i >= 0 && !used.has(i + 1)) return take(i + 1);
    return null;
  });
  return objects.map((o, k) => {
    if (own[k] != null) return own[k];
    if (!o.extra) {
      while (spare.length && used.has(spare[0]!)) spare.shift();
      const n = spare.shift();
      if (n != null) return take(n);
    }
    return take(extraNumbers(quantity, used, 1)[0]!);
  });
}

/**
 * The copy number for a clone of a part: a free waiting copy first, otherwise
 * an extra copy past the quantity. A rejected file takes no more. `pool` is the
 * numbers the builder may use for the part, `taken` those already on it.
 */
export function cloneNumber(part: { quantity: number; rejected: unknown }, pool: Iterable<number>, taken: ReadonlySet<number>, also: Iterable<number> = []): { n: number } | { why: string } {
  const used = new Set([...taken, ...also]);
  const free = [...new Set(pool)].filter((n) => !used.has(n)).sort((a, b) => a - b)[0];
  if (free !== undefined) return { n: free };
  if (part.rejected) return { why: "This file was rejected, so it can't have more copies." };
  return { n: extraNumbers(part.quantity, used, 1)[0]! };
}
