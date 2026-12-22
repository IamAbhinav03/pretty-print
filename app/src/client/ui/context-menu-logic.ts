import type { IconName } from "./pixel/icons";

/*
 * The thinking behind right-click menus, kept apart from React so it can be
 * tested: what goes in a menu, where it sits on screen, how the keys move
 * through it, and when the browser's own menu is left alone.
 */

type Common = {
  label: string;
  icon?: IconName;
  /** Why it cannot be used right now, shown under its label. `true` for no reason worth saying. */
  disabled?: string | boolean | null;
};

/** Does something. */
export type ActionItem = Common & { kind?: "action"; onSelect: () => void; danger?: boolean; /** A short key hint, like "Del". */ keys?: string };
/** Goes to a page in the app (a react-router path), or opens it in a new tab. */
export type LinkItem = Common & { kind: "link"; to: string; newTab?: boolean };
/** Copies some words, then says so: "Copied J-7K3QX". */
export type CopyItem = Common & { kind: "copy"; text: string; /** What the toast says; "Copied <text>" by default. */ said?: string };
export type SeparatorItem = { kind: "separator" };
/** A small heading over the items after it, up to the next separator. */
export type LabelItem = { kind: "label"; label: string };

export type MenuItem = ActionItem | LinkItem | CopyItem | SeparatorItem | LabelItem;
/** Leave things out with `cond && item`. */
export type MenuEntry = MenuItem | null | undefined | false | "" | 0;
export type MenuSource = MenuEntry[] | (() => MenuEntry[]);

export type ChoosableItem = ActionItem | LinkItem | CopyItem;

export const isChoosable = (item: MenuItem): item is ChoosableItem => item.kind !== "separator" && item.kind !== "label";
export const isOff = (item: MenuItem) => isChoosable(item) && Boolean(item.disabled);
export const reasonOf = (item: ChoosableItem) => (typeof item.disabled === "string" && item.disabled.trim() ? item.disabled : null);

export const sourceItems = (source: MenuSource): MenuEntry[] => (typeof source === "function" ? source() : source);

/**
 * The items as they are shown: blanks dropped, a copy or link that is already
 * there dropped (a code chip inside a row that copies the same code), no
 * separator at either end or twice in a row, no heading with nothing under it.
 */
export function tidyMenu(entries: readonly MenuEntry[]): MenuItem[] {
  const seen = new Set<string>();
  const kept: MenuItem[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    if (entry.kind === "copy" || entry.kind === "link") {
      const key = entry.kind === "copy" ? `copy:${entry.text}` : `link:${entry.to}:${entry.newTab ? 1 : 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    kept.push(entry);
  }
  // Headings with nothing under them go first, so the separators around them can be tidied after.
  const headed = kept.filter((item, i) => item.kind !== "label" || (kept[i + 1] !== undefined && isChoosable(kept[i + 1]!)));
  const out: MenuItem[] = [];
  for (const item of headed) {
    if (item.kind === "separator" && (out.length === 0 || out[out.length - 1]!.kind === "separator")) continue;
    out.push(item);
  }
  while (out.length && out[out.length - 1]!.kind === "separator") out.pop();
  return out;
}

/** Menus from the thing clicked and the things around it, nearest first, with a line between each. */
export function joinMenus(groups: ReadonlyArray<readonly MenuEntry[]>): MenuItem[] {
  return tidyMenu(groups.flatMap((g, i) => (i === 0 ? [...g] : [{ kind: "separator" } as const, ...g])));
}

/** Runs of items between separators, each with its heading if it has one. */
export function sectionsOf(items: readonly MenuItem[]): Array<{ label: string | null; items: Array<{ item: ChoosableItem; index: number }> }> {
  const sections: Array<{ label: string | null; items: Array<{ item: ChoosableItem; index: number }> }> = [{ label: null, items: [] }];
  items.forEach((item, index) => {
    const last = sections[sections.length - 1]!;
    if (item.kind === "separator") sections.push({ label: null, items: [] });
    else if (item.kind === "label") {
      if (last.items.length || last.label) sections.push({ label: item.label, items: [] });
      else last.label = item.label;
    } else last.items.push({ item, index });
  });
  return sections.filter((s) => s.items.length > 0);
}

/* ---------- moving through it with the keys ---------- */

/**
 * The next item to land on, wrapping round the ends. Switched-off items can
 * still be landed on, so their reason is read out; separators and headings
 * cannot. From -1 going down is the first item; going up, the last.
 */
export function stepFocus(items: readonly MenuItem[], from: number, step: 1 | -1): number {
  const n = items.length;
  if (!items.some(isChoosable)) return -1;
  let i = from < 0 ? (step === 1 ? -1 : n) : from;
  for (let k = 0; k < n; k += 1) {
    i = (i + step + n) % n;
    if (isChoosable(items[i]!)) return i;
  }
  return -1;
}

export const firstFocus = (items: readonly MenuItem[]) => stepFocus(items, -1, 1);
export const lastFocus = (items: readonly MenuItem[]) => stepFocus(items, -1, -1);

/** Typing letters jumps to the next item whose label starts with them. */
export function typeAhead(items: readonly MenuItem[], from: number, typed: string): number {
  const want = typed.toLowerCase();
  if (!want) return from;
  const n = items.length;
  // One letter moves on from where we are, so pressing it again cycles; more letters keep refining in place.
  const start = want.length === 1 ? from + 1 : Math.max(from, 0);
  for (let k = 0; k < n; k += 1) {
    const i = (((start + k) % n) + n) % n;
    const item = items[i]!;
    if (isChoosable(item) && item.label.toLowerCase().startsWith(want)) return i;
  }
  return from;
}

/* ---------- where it sits ---------- */

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Placement = { left: number; top: number; maxHeight: number | null; flipX: boolean; flipY: boolean };

/**
 * At the pointer, opening down and to the right. Where that runs off the
 * screen it opens the other way (up, or to the left of the pointer), and it
 * is always kept `margin` inside the edges. Taller than the screen, it
 * scrolls.
 */
export function placeMenu(at: Point, size: Size, view: Size, margin = 8): Placement {
  const gap = 2;
  const room = Math.max(0, view.height - margin * 2);
  const height = Math.min(size.height, room);
  const maxHeight = size.height > room ? room : null;

  let left = at.x + gap;
  const flipX = left + size.width > view.width - margin && at.x - gap - size.width >= margin;
  if (flipX) left = at.x - gap - size.width;
  left = clamp(left, margin, Math.max(margin, view.width - margin - size.width));

  let top = at.y + gap;
  const flipY = top + height > view.height - margin && at.y - gap - height >= margin;
  if (flipY) top = at.y - gap - height;
  top = clamp(top, margin, Math.max(margin, view.height - margin - height));

  return { left, top, maxHeight, flipX, flipY };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Opened from the keyboard there is no pointer: under a small thing, a little in from its left; over the middle of a big one. */
export function anchorFor(rect: { left: number; top: number; width: number; height: number }): Point {
  if (rect.height > 120 || rect.width <= 0) return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  return { x: rect.left + Math.min(16, rect.width / 2), y: rect.top + rect.height };
}

/** A right-press that wandered this far was a drag (turning the view round), not a click. */
export const movedFar = (a: Point, b: Point, slop = 4) => Math.hypot(a.x - b.x, a.y - b.y) >= slop;

/* ---------- when the browser keeps its own menu ---------- */

const TYPING =
  'textarea, select, [contenteditable]:not([contenteditable="false"]), [data-native-menu], input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=range]):not([type=color]):not([type=file]):not([type=image]):not([type=hidden])';

/**
 * Inside a text box, a select or anything editable (so Paste is there), and
 * whenever Shift is held, the browser's own menu shows instead of ours.
 */
export function keepsNativeMenu(target: unknown, shiftKey = false): boolean {
  if (shiftKey) return true;
  const el = target as { closest?: (selector: string) => unknown } | null;
  return typeof el?.closest === "function" && Boolean(el.closest(TYPING));
}

/** The menu key, or Shift+F10: open the menu of what has focus. */
export const isMenuKey = (e: { key: string; shiftKey: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }) =>
  e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey);

/* ---------- the menu for anywhere else ---------- */

export type PageContext = {
  /** The link that was right-clicked, if any, as a full address. */
  link: string | null;
  /** Words selected on the page. */
  selection: string;
  canBack: boolean;
  canForward: boolean;
  /** This page's full address. */
  page: string;
};

export type PageActions = { openLink: () => void; openLinkInNewTab: () => void; back: () => void; forward: () => void; reload: () => void };

/** Short on purpose: the link first if there is one, then a selection to copy, then the page. */
export function pageMenu(at: PageContext, act: PageActions): MenuEntry[] {
  return [
    at.link && { kind: "label", label: "Link" },
    at.link && { label: "Open link", icon: "right", onSelect: act.openLink },
    at.link && { label: "Open link in a new tab", icon: "external", onSelect: act.openLinkInNewTab },
    at.link && { kind: "copy", label: "Copy link", icon: "link", text: at.link, said: "Copied the link" },
    { kind: "separator" },
    at.selection.trim() && { kind: "copy", label: "Copy", icon: "copy", text: at.selection, said: "Copied" },
    { kind: "separator" },
    { label: "Back", icon: "back", onSelect: act.back, disabled: !at.canBack },
    { label: "Forward", icon: "forward", onSelect: act.forward, disabled: !at.canForward },
    { label: "Reload", icon: "refresh", onSelect: act.reload },
    { kind: "copy", label: "Copy link to this page", icon: "link", text: at.page, said: "Copied the link to this page" },
  ];
}
