/*
 * Where the buddy can stand: the floor of its playground, and the top edges
 * of the cards and sheets on the page. All numbers are px in the playground
 * (the fixed layer over the main area), with y growing downward.
 *
 * Cards are found by class: the marker sheets (`.px`) inside <main> that are
 * big enough to stand on. Anything can opt in with `data-ledge`, and out (with
 * everything inside it) with `data-no-ledge`.
 */

export type Ledge = {
  /** The card, or null for the floor. */
  el: Element | null;
  /** The open stretch of the top edge. */
  left: number;
  right: number;
  /** The top edge: where its feet go. */
  y: number;
  /** The card's bottom edge: where a wall up its side starts. */
  bottom: number;
  /** Where the card's box was on screen last time, to tell how far it moved. */
  rx: number;
  ry: number;
  /** How much of each end of the edge is covered by something else. */
  inL: number;
  inR: number;
};

/** Where the playground sits on screen. */
export type Ground = { left: number; top: number; width: number; height: number };

/** The creature's drawn body inside its square box, in px. */
export type Body = {
  size: number;
  /** First and last columns with paint in them. */
  left: number;
  right: number;
  /** Empty space under the feet and above the head. */
  foot: number;
  head: number;
  /** Feet to the top of the head. */
  tall: number;
};

/**
 * A jump (or a hop off an end) to another ledge, or a climb: up a card's
 * side and over the top, or up the side of the playground (the sidebar's
 * edge, the window's edge) and then a leap across onto a card near it.
 */
export type Move =
  | { kind: "jump"; from: number; to: Ledge; land: number }
  | { kind: "climb"; from: number; to: Ledge; wall: number; face: 1 | -1; leap?: number };

const CARDS = "main .px, [data-ledge]";
/** Never a ledge, nor anything inside one of these. */
const NOT_LEDGE =
  "[data-no-ledge], button, input, select, textarea, label, [role=button], [role=checkbox], [role=switch], [role=tab], [role=option], [role=menuitem], [role=dialog], [role=alertdialog], dialog, [aria-modal=true], .buddy-ground";

/** Up to this high onto a ledge in one jump. */
export const JUMP_UP = 110;
/** Down to this far below in one jump. */
const JUMP_DOWN = 360;
/** Up to this far sideways in one jump. */
const JUMP_ACROSS = 170;

export const xMin = (l: Ledge, b: Body) => l.left - b.left;
export const xMax = (l: Ledge, b: Body) => l.right - b.right;
/** The middle of the body, for a box at `x`. */
export const centre = (x: number, b: Body) => x + (b.left + b.right) / 2;
export const same = (a: Ledge, b: Ledge) => a.el === b.el;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function floorOf(g: Ground, floor?: Ledge): Ledge {
  const l = floor ?? { el: null, left: 0, right: 0, y: 0, bottom: 0, rx: 0, ry: 0, inL: 0, inR: 0 };
  l.left = 0;
  l.right = g.width;
  l.y = l.bottom = g.height;
  return l;
}

/* ---------- what is on top where ---------- */

/** The topmost element at a point, looking past the buddy itself. */
export function topAt(x: number, y: number, skip: Element | null): Element | null {
  const hit = document.elementFromPoint(x, y);
  if (!hit || !skip?.contains(hit)) return hit;
  return document.elementsFromPoint(x, y).find((n) => !skip.contains(n)) ?? null;
}

const owns = (el: Element, x: number, y: number, skip: Element | null) => {
  const hit = topAt(x, y, skip);
  return Boolean(hit && (hit === el || el.contains(hit)));
};

/**
 * Turn a card into a ledge, if its top edge is on screen with room above it
 * for the buddy, and not covered (by a dialog, a drawer, a scroll box's edge).
 */
export function ledgeOf(el: Element, g: Ground, b: Body, skip: Element | null, r = el.getBoundingClientRect()): Ledge | null {
  const y = r.top - g.top - 1;
  if (y < b.tall + 4 || y > g.height - 14) return null;
  const a = Math.max(r.left, g.left) + 10;
  const z = Math.min(r.right, g.left + g.width) - 10;
  if (z - a < 40) return null;
  const probe = r.top + 3;
  const mid = (a + z) / 2;
  if (!owns(el, mid, probe, skip)) return null;
  // Find where the open part of the edge ends, if something covers an end.
  const edge = (end: number) => {
    if (owns(el, end, probe, skip)) return end;
    let ok = mid;
    let bad = end;
    for (let i = 0; i < 5; i += 1) {
      const m = (ok + bad) / 2;
      if (owns(el, m, probe, skip)) ok = m;
      else bad = m;
    }
    return ok;
  };
  const lo = edge(a) - 10;
  const hi = edge(z) + 10;
  if (hi - lo < b.right - b.left + 12) return null;
  return { el, left: lo - g.left, right: hi - g.left, y, bottom: r.bottom - g.top, rx: r.left, ry: r.top, inL: lo - r.left, inR: r.right - hi };
}

function bigEnough(el: Element, r: DOMRect) {
  const opted = el.hasAttribute("data-ledge");
  return r.width >= (opted ? 80 : 140) && r.height >= (opted ? 4 : 48);
}

function shown(el: Element) {
  return typeof el.checkVisibility !== "function" || el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

/** Every card top on screen that it could stand on, highest first, then the floor. */
export function measure(g: Ground, b: Body, floor: Ledge, skip: Element | null): Ledge[] {
  const out: Ledge[] = [];
  let looked = 0;
  for (const el of document.querySelectorAll(CARDS)) {
    if ((looked += 1) > 800 || out.length >= 40) break;
    const r = el.getBoundingClientRect();
    const y = r.top - g.top;
    if (y < b.tall + 4 || y > g.height - 14 || r.right < g.left + 40 || r.left > g.left + g.width - 40) continue;
    if (!bigEnough(el, r) || el.closest(NOT_LEDGE) || !shown(el)) continue;
    const l = ledgeOf(el, g, b, skip, r);
    if (l) out.push(l);
  }
  out.sort((p, q) => p.y - q.y);
  out.push(floor);
  return out;
}

/** The card an element sits in: the nearest one big enough to stand on. */
export function cardOf(el: Element | null): Element | null {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (!n.matches(CARDS) || n.closest(NOT_LEDGE)) continue;
    if (bigEnough(n, n.getBoundingClientRect())) return n;
  }
  return null;
}

/**
 * Follow a ledge as the page scrolls or shifts: one layout read. Returns how
 * far it moved, or null if it is gone.
 */
export function track(l: Ledge, g: Ground): { dx: number; dy: number } | null {
  if (!l.el) {
    floorOf(g, l);
    return { dx: 0, dy: 0 };
  }
  if (!l.el.isConnected) return null;
  const r = l.el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  const dx = r.left - l.rx;
  const dy = r.top - l.ry;
  l.rx = r.left;
  l.ry = r.top;
  l.y = r.top - g.top - 1;
  l.bottom = r.bottom - g.top;
  l.left = Math.max(0, r.left - g.left + l.inL);
  l.right = Math.min(g.width, r.right - g.left - l.inR);
  return { dx, dy };
}

/** The first ledge under a point (by the middle of the body), or the floor. */
export function below(all: Ledge[], cx: number, y: number, floor: Ledge, not?: Ledge): Ledge {
  let best = floor;
  for (const l of all) {
    if (!l.el || l === not || (not && same(l, not))) continue;
    if (l.y > y + 1 && l.y < best.y && cx >= l.left + 6 && cx <= l.right - 6) best = l;
  }
  return best;
}

/* ---------- getting from one ledge to another ---------- */

/** Every move it could make from ledge `a`. */
export function movesFrom(a: Ledge, all: Ledge[], b: Body, g: Ground, floor: Ledge): Move[] {
  const moves: Move[] = [];
  const half = (b.right - b.left) / 2;
  const mid = (b.left + b.right) / 2;
  const lo = xMin(a, b);
  const hi = xMax(a, b);
  if (hi < lo) return moves;

  // Hop off either end of a card, down to whatever is underneath.
  if (a.el) {
    for (const dir of [-1, 1] as const) {
      const raw = dir < 0 ? a.left - half - 4 : a.right + half + 4;
      // A card as wide as the screen (phones): it drops down in front of the card's edge.
      const cx = clamp(raw, half + 2, g.width - half - 2);
      if (Math.abs(cx - raw) > 2 * half + 8) continue;
      const to = below(all, cx, a.y, floor, a);
      if (to.y - a.y < 20) continue;
      moves.push({ kind: "jump", from: dir < 0 ? lo : hi, to, land: clamp(cx - mid, xMin(to, b), xMax(to, b)) });
    }
  }

  for (const t of all) {
    if (!t.el || same(t, a)) continue;
    const tlo = xMin(t, b);
    const thi = xMax(t, b);
    if (thi < tlo) continue;
    const rise = a.y - t.y;

    // Jumps: across a gap, up past the end of a card above, or down into a card it is standing on.
    if (rise <= JUMP_UP && rise >= -JUMP_DOWN) {
      let jump: { from: number; land: number } | null = null;
      if (t.left >= a.right - 8) jump = { from: hi, land: tlo + 4 };
      else if (t.right <= a.left + 8) jump = { from: lo, land: thi - 4 };
      else if (rise > 8) {
        if (a.left < t.left - half) jump = { from: clamp(t.left - b.right - 6, lo, hi), land: tlo + 4 };
        else if (a.right > t.right + half) jump = { from: clamp(t.right - b.left + 6, lo, hi), land: thi - 4 };
      } else if (rise < -8 && a.el?.contains(t.el)) {
        const from = clamp((tlo + thi) / 2, lo, hi);
        jump = { from, land: clamp(from, tlo, thi) };
      }
      if (jump && Math.abs(jump.land - jump.from) <= JUMP_ACROSS) moves.push({ kind: "jump", to: t, ...jump });
    }

    // Climbs: up the side of a card that rises beside or above this ledge.
    if (rise > 40 && a.y - t.bottom <= b.tall + 40) {
      for (const face of [1, -1] as const) {
        // Hugging its left side it faces right, and the other way round. The
        // wall has to rise from this ledge, or right beside its end.
        const side = face > 0 ? t.left : t.right;
        if (face > 0 ? side < a.left - 6 || side > a.right + half : side > a.right + 6 || side < a.left - half) continue;
        const want = face > 0 ? side - b.right + 3 : side - b.left - 3;
        const wall = clamp(want, -b.left, g.width - b.right);
        // Pressed against the screen's edge it may overlap the card, but some of it must stick out past the side.
        if (Math.abs(wall - want) > 2 * half - 18) continue;
        moves.push({ kind: "climb", from: clamp(wall, lo, hi), to: t, wall, face });
      }
    }
  }

  // The sides of the playground are walls too: up one, then a leap onto a card near it.
  for (const face of [-1, 1] as const) {
    const wall = face < 0 ? -b.left : g.width - b.right;
    if (wall < lo - half - 2 || wall > hi + half + 2) continue;
    for (const t of all) {
      if (!t.el || same(t, a) || a.y - t.y < 60) continue;
      const tlo = xMin(t, b);
      const thi = xMax(t, b);
      if (thi < tlo) continue;
      const leap = face < 0 ? tlo + 4 : thi - 4;
      if (Math.abs(leap - wall) > JUMP_ACROSS) continue;
      moves.push({ kind: "climb", from: clamp(wall, lo, hi), to: t, wall, face, leap });
    }
  }
  return moves;
}

type Trail = { ledge: Ledge; first: Move | null; steps: number };

/** Every ledge it can get to from `from`, each with the first move on the way. */
export function reach(from: Ledge, all: Ledge[], b: Body, g: Ground, floor: Ledge, depth = 7): Trail[] {
  const nodes = all.some((l) => same(l, from)) ? all : [...all, from];
  const seen = new Map<Element | null, Trail>([[from.el, { ledge: from, first: null, steps: 0 }]]);
  let edge: Trail[] = [seen.get(from.el)!];
  for (let d = 0; d < depth && edge.length; d += 1) {
    const next: Trail[] = [];
    for (const at of edge) {
      for (const m of movesFrom(at.ledge, nodes, b, g, floor)) {
        if (seen.has(m.to.el)) continue;
        const trail = { ledge: m.to, first: at.first ?? m, steps: d + 1 };
        seen.set(m.to.el, trail);
        next.push(trail);
      }
    }
    edge = next;
  }
  return [...seen.values()];
}

/**
 * The first move toward `to`, along a shortest way there. When several first
 * moves lead there as quickly, the cheapest wins: by default the one that
 * starts nearest to `x`, where it stands.
 */
export function firstMove(from: Ledge, to: Ledge, x: number, all: Ledge[], b: Body, g: Ground, floor: Ledge, cost = (m: Move) => Math.abs(m.from - x)): Move | null {
  const nodes = all.some((l) => same(l, to)) ? all : [...all, to];
  const steps = new Map<Element | null, number>();
  const stepsFrom = (l: Ledge) => {
    if (!steps.has(l.el)) steps.set(l.el, reach(l, nodes, b, g, floor).find((t) => same(t.ledge, to))?.steps ?? Infinity);
    return steps.get(l.el)!;
  };
  let best: Move | null = null;
  let bestSteps = Infinity;
  let bestCost = Infinity;
  for (const m of movesFrom(from, nodes, b, g, floor)) {
    const n = same(m.to, to) ? 0 : stepsFrom(m.to);
    if (n === Infinity || n > bestSteps) continue;
    const c = cost(m);
    if (n < bestSteps || c < bestCost) {
      best = m;
      bestSteps = n;
      bestCost = c;
    }
  }
  return best;
}
