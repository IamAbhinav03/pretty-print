import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";

import {
  anchorFor,
  firstFocus,
  isChoosable,
  isMenuKey,
  joinMenus,
  keepsNativeMenu,
  lastFocus,
  movedFar,
  pageMenu,
  placeMenu,
  reasonOf,
  sectionsOf,
  sourceItems,
  stepFocus,
  typeAhead,
  type ChoosableItem,
  type MenuEntry,
  type MenuItem,
  type MenuSource,
  type Placement,
  type Point,
} from "./context-menu-logic";
import { PixelIcon } from "./pixel/icons";
import { useToast } from "./toast";

export type { MenuEntry, MenuItem, MenuSource } from "./context-menu-logic";

/*
 * Right-click menus. One provider near the root shows at most one menu.
 * Anything people act on spreads `useContextMenu(items)` on itself; a
 * right-click, a long press on a touch screen, or the menu key (Shift+F10)
 * there opens its menu at the pointer (or under it, from the keys). Menus of
 * the things around the one clicked join on below it, nearest first, so a
 * code chip inside a row shows its Copy and then the row's own items.
 * Anywhere without a menu gets a short page menu: the link, a selection,
 * back, forward, reload.
 *
 * The browser's own menu stays inside text boxes and editable things (for
 * Paste), and whenever Shift is held.
 */

type Opts = {
  /** Read out as the menu's name: "J-7K3QX", "Plate". */
  label?: string;
  /** Just before it shows, such as picking the row that was right-clicked. */
  onOpen?: () => void;
  /** No menu here right now. */
  off?: boolean;
  /**
   * Over a 3D view that turns round on a right-drag: the menu waits for the
   * button to come up, and only shows if the pointer did not move. It shows
   * alone, without the menus around it.
   */
  dragSafe?: boolean;
};

type Group = { source: MenuSource; opts: Opts };
type How = "pointer" | "keyboard" | "touch";

/** The menus each event passed on its way up, innermost first. Read by the provider once it reaches the document. */
const gathered = new WeakMap<Event, Group[]>();
/** Events a menu has taken over without showing one yet (the plate builder waits to see whether a right-press drags). */
const taken = new WeakSet<Event>();

function gather(event: Event, group: Group) {
  const list = gathered.get(event);
  if (list) list.push(group);
  else gathered.set(event, [group]);
}

/** Whether a menu is showing. Dialogs ask, so Escape closes the menu and not the dialog under it. */
let showing = false;
export const isContextMenuOpen = () => showing;

const inMenu = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest("[data-context-menu]"));

const selectionText = () => window.getSelection()?.toString() ?? "";

export type MenuProps = {
  onContextMenu: (e: ReactMouseEvent) => void;
  onKeyDown: (e: ReactKeyboardEvent) => void;
  onPointerDown: (e: ReactPointerEvent) => void;
  onPointerDownCapture?: (e: ReactPointerEvent) => void;
  onPointerMoveCapture?: (e: ReactPointerEvent) => void;
  onPointerUpCapture?: (e: ReactPointerEvent) => void;
  "data-menu": "";
};

/** The right-press under way over a drag-safe menu (there is only ever one pointer's right button). */
let rightPress: { at: Point; up: boolean; moved: boolean; waiting: (() => void) | null } | null = null;

type OpenOptions = { label?: string; keyboard?: boolean; /** What it is about: decides which dialog, if any, it opens inside. */ from?: Element | null };

export type MenuApi = {
  /** Props for one element, without a hook (for rows drawn in a loop). */
  bind: (source: MenuSource, opts?: Opts) => MenuProps;
  /** Show a menu now, at a point on screen. */
  open: (at: Point, source: MenuSource, opts?: OpenOptions) => void;
  close: () => void;
  /** Keep the browser's menu and the page menu off this event: the caller shows one itself, later or not at all. */
  take: (event: Event) => void;
};

const NOOP = () => {};
const NO_PROPS: MenuProps = { onContextMenu: NOOP, onKeyDown: NOOP, onPointerDown: NOOP, "data-menu": "" };
const NO_API: MenuApi = { bind: () => NO_PROPS, open: NOOP, close: NOOP, take: NOOP };

const Context = createContext<MenuApi | null>(null);

/** The menu API: open one yourself, or bind menus to elements in a loop. Does nothing outside the provider. */
export function useMenu(): MenuApi {
  return useContext(Context) ?? NO_API;
}

/** Spread on anything people act on: `<li {...useContextMenu(() => [...])}>`. Items are worked out when it opens. */
export function useContextMenu(source: MenuSource, opts: Opts = {}): MenuProps {
  return useMenu().bind(source, opts);
}

/** Copies words, even where the clipboard API is not allowed (plain http on the local network). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused: try the old way.
  }
  const back = document.activeElement as HTMLElement | null;
  // Inside a dialog, so its focus trap does not pull focus straight back out of the box.
  const home = back?.closest?.('[role="dialog"], [role="alertdialog"]') ?? document.body;
  const box = document.createElement("textarea");
  box.value = text;
  box.setAttribute("readonly", "");
  box.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none";
  home.appendChild(box);
  box.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  box.remove();
  back?.focus?.({ preventScroll: true });
  return ok;
}

/** Where a menu opened from the keys goes: by the thing with focus, or the middle of the screen. */
function anchorOf(target: EventTarget | null): Point {
  if (!(target instanceof Element) || target === document.body || target === document.documentElement) return { x: window.innerWidth / 2, y: window.innerHeight / 3 };
  return anchorFor(target.getBoundingClientRect());
}

const canGoBack = () => {
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  return typeof idx === "number" ? idx > 0 : window.history.length > 1;
};
const canGoForward = () => (window as { navigation?: { canGoForward?: boolean } }).navigation?.canGoForward ?? true;

type Shown = { id: number; items: MenuItem[]; at: Point; label: string; how: How; back: HTMLElement | null; home: Element };

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { key: page } = useLocation();
  const [menu, setMenu] = useState<Shown | null>(null);
  const shown = useRef<Shown | null>(null);
  shown.current = menu;
  const count = useRef(0);
  const openedAt = useRef(0);
  // When a menu last opened from the keys or a long press: the browser may follow with a contextmenu event of its own.
  const recent = useRef({ keys: 0, press: 0 });
  // Words selected before the right-press began (a right-click can select a word by itself).
  const before = useRef("");
  const press = useRef<{ id: number; at: Point; groups: Group[]; target: Element | null; timer: number; fired: boolean } | null>(null);

  const cancelPress = useCallback(() => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }, []);

  const close = useCallback((restore: boolean) => {
    const m = shown.current;
    if (!m) return;
    shown.current = null;
    showing = false;
    setMenu(null);
    if (restore && m.back?.isConnected) m.back.focus({ preventScroll: true });
  }, []);

  const show = useCallback(
    (at: Point, groups: Group[], how: How, from: EventTarget | null) => {
      const items = joinMenus(groups.map((g) => sourceItems(g.source)));
      if (!items.some(isChoosable)) return false;
      for (const g of groups) g.opts.onOpen?.();
      const active = document.activeElement;
      const back = inMenu(active) ? (shown.current?.back ?? null) : active instanceof HTMLElement ? active : null;
      const el = from instanceof Element ? from : null;
      count.current += 1;
      const next: Shown = {
        id: count.current,
        items,
        at,
        how,
        back,
        label: groups.map((g) => g.opts.label).find(Boolean) ?? "Actions",
        // Inside a dialog the menu opens in it, so the dialog's focus trap and outside-click let it be.
        home: el?.closest('[role="dialog"], [role="alertdialog"]') ?? document.body,
      };
      shown.current = next;
      showing = true;
      openedAt.current = performance.now();
      setMenu(next);
      cancelPress();
      return true;
    },
    [cancelPress],
  );

  const pageGroup = useCallback(
    (target: EventTarget | null): Group => {
      const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
      return {
        opts: { label: "Page" },
        source: () =>
          pageMenu(
            { link: link?.href ?? null, selection: selectionText(), canBack: canGoBack(), canForward: canGoForward(), page: window.location.href },
            {
              // A click keeps what the link does: in-app links move without reloading, downloads download.
              openLink: () => link?.click(),
              openLinkInNewTab: () => link && window.open(link.href, "_blank", "noopener"),
              back: () => void navigate(-1),
              forward: () => void navigate(1),
              reload: () => window.location.reload(),
            },
          ),
      };
    },
    [navigate],
  );

  // A copy of what was selected before the press, at the top of an element's menu.
  const selectionGroup = (): Group[] => {
    const words = before.current;
    return words.trim() && words === selectionText() ? [{ opts: {}, source: [{ kind: "copy", label: "Copy", icon: "copy", text: words, said: "Copied" }] }] : [];
  };

  useEffect(() => {
    const onContext = (e: MouseEvent) => {
      if (inMenu(e.target) || taken.has(e)) {
        e.preventDefault();
        return;
      }
      if (keepsNativeMenu(e.target, e.shiftKey)) return;
      const kind = (e as PointerEvent).pointerType;
      const fromKeys = e.button === 0 && (kind === "" || (e.clientX === 0 && e.clientY === 0 && e.screenX === 0));
      const how: How = fromKeys ? "keyboard" : kind === "touch" ? "touch" : "pointer";
      // The browser's own echo of a menu we just opened from the keys or a long press: already answered.
      const now = performance.now();
      if ((how === "keyboard" && now - recent.current.keys < 700) || (how === "touch" && now - recent.current.press < 900)) {
        e.preventDefault();
        return;
      }
      const at = fromKeys ? anchorOf(e.target) : { x: e.clientX, y: e.clientY };
      const groups = gathered.get(e);
      if (groups?.length && show(at, [...(fromKeys ? [] : selectionGroup()), ...groups], how, e.target)) {
        e.preventDefault();
        return;
      }
      // Someone else has it (the 3D views turn round on a right-drag), or a long press on a phone: leave it be.
      if (e.defaultPrevented || how === "touch") return;
      if (show(at, [pageGroup(e.target)], how, e.target)) e.preventDefault();
    };

    const onKey = (e: KeyboardEvent) => {
      if (!isMenuKey(e) || inMenu(e.target)) return;
      if (keepsNativeMenu(e.target)) return;
      const at = anchorOf(e.target);
      const groups = gathered.get(e);
      const opened = groups?.length ? show(at, groups, "keyboard", e.target) : false;
      if (!opened && (e.defaultPrevented || !show(at, [pageGroup(e.target)], "keyboard", e.target))) return;
      e.preventDefault();
      recent.current.keys = performance.now();
    };

    /* ----- outside the menu: a press closes it; a right-press notes the selection ----- */
    const onPressAnywhere = (e: PointerEvent) => {
      if (e.button === 2 || (e.button === 0 && e.ctrlKey) || e.pointerType === "touch") before.current = selectionText();
      if (shown.current && !inMenu(e.target)) close(false);
    };

    /* ----- a long press on a touch screen ----- */
    const onDown = (e: PointerEvent) => {
      cancelPress();
      if (e.pointerType !== "touch" || !e.isPrimary) return;
      const groups = gathered.get(e);
      if (!groups?.length) return;
      const at = { x: e.clientX, y: e.clientY };
      const target = e.target instanceof Element ? e.target : null;
      press.current = {
        id: e.pointerId,
        at,
        groups,
        target,
        fired: false,
        timer: window.setTimeout(() => {
          const p = press.current;
          if (!p) return;
          if (show(p.at, p.groups, "touch", p.target)) {
            press.current = { ...p, fired: true };
            recent.current.press = performance.now();
            // A long press may have started selecting words; the menu is what was wanted.
            window.getSelection()?.removeAllRanges();
          }
        }, 550),
      };
    };
    const onMove = (e: PointerEvent) => {
      const p = press.current;
      // Moving is scrolling: no menu.
      if (p && !p.fired && e.pointerId === p.id && movedFar(p.at, { x: e.clientX, y: e.clientY }, 10)) cancelPress();
    };
    const onUp = (e: PointerEvent) => {
      const p = press.current;
      if (!p || e.pointerId !== p.id) return;
      window.clearTimeout(p.timer);
      press.current = null;
      if (!p.fired || e.type !== "pointerup") return;
      // The finger lifting would click what was under it: the menu already answered that press.
      const swallow = (click: Event) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 450);
    };

    /* ----- anything that moves the page closes it ----- */
    const onScroll = (e: Event) => {
      cancelPress();
      // A scroll event arrives a frame after the scroll: one that ended just before the menu opened (or a page still coasting) leaves it be.
      if (performance.now() - openedAt.current < 200) return;
      if (shown.current && !inMenu(e.target)) close(true);
    };
    const onResize = () => close(true);
    const onBlur = () => {
      cancelPress();
      close(false);
    };

    document.addEventListener("contextmenu", onContext);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPressAnywhere, true);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("blur", onBlur);
    return () => {
      cancelPress();
      document.removeEventListener("contextmenu", onContext);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPressAnywhere, true);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onResize);
      window.removeEventListener("blur", onBlur);
    };
  }, [show, close, cancelPress, pageGroup]);

  // A new page: whatever the menu was about has gone.
  const firstPage = useRef(page);
  useEffect(() => {
    if (page !== firstPage.current) close(false);
  }, [page, close]);
  useEffect(() => () => void (showing = false), []);

  const api = useMemo<MenuApi>(
    () => ({
      bind: (source, opts = {}) => {
        if (opts.dragSafe) return dragSafeProps(source, opts);
        return {
          "data-menu": "",
          onContextMenu: (e) => {
            if (!opts.off && !keepsNativeMenu(e.target, e.shiftKey)) gather(e.nativeEvent, { source, opts });
          },
          onKeyDown: (e) => {
            if (!opts.off && isMenuKey(e) && !keepsNativeMenu(e.target)) gather(e.nativeEvent, { source, opts });
          },
          onPointerDown: (e) => {
            if (!opts.off && e.pointerType === "touch" && !keepsNativeMenu(e.target)) gather(e.nativeEvent, { source, opts });
          },
        };
      },
      open: (at, source, opts = {}) => {
        show(at, [{ source, opts: { label: opts.label } }], opts.keyboard ? "keyboard" : "pointer", opts.from ?? null);
        if (opts.keyboard) recent.current.keys = performance.now();
      },
      close: () => close(true),
      take: (event) => void taken.add(event),
    }),
    [show, close],
  );

  /** A right-click that may be a right-drag: wait for the button to come up still (a Mac sends the menu event on the press). */
  function dragSafeProps(source: MenuSource, opts: Opts): MenuProps {
    const group: Group = { source, opts };
    const openAt = (at: Point, target: EventTarget | null) => show(at, [group], "pointer", target);
    return {
      "data-menu": "",
      onPointerDownCapture: (e) => {
        rightPress = e.button === 2 && e.pointerType !== "touch" ? { at: { x: e.clientX, y: e.clientY }, up: false, moved: false, waiting: null } : null;
      },
      onPointerMoveCapture: (e) => {
        const r = rightPress;
        if (r && !r.up && !r.moved && movedFar(r.at, { x: e.clientX, y: e.clientY })) r.moved = true;
      },
      onPointerUpCapture: (e) => {
        const r = rightPress;
        if (!r || e.button !== 2) return;
        r.up = true;
        if (movedFar(r.at, { x: e.clientX, y: e.clientY })) r.moved = true;
        if (r.waiting) {
          rightPress = null;
          if (!r.moved) r.waiting();
        }
      },
      onContextMenu: (e) => {
        if (opts.off || keepsNativeMenu(e.target, e.shiftKey) || (e.nativeEvent as PointerEvent).pointerType === "touch") return;
        taken.add(e.nativeEvent);
        e.preventDefault();
        const at = { x: e.clientX, y: e.clientY };
        const target = e.target;
        const r = rightPress;
        if (r && !r.up) {
          r.waiting = () => openAt(at, target);
          return;
        }
        rightPress = null;
        if (!r?.moved) openAt(at, target);
      },
      onKeyDown: (e) => {
        if (!opts.off && isMenuKey(e) && !keepsNativeMenu(e.target)) gather(e.nativeEvent, group);
      },
      onPointerDown: NOOP,
    };
  }

  const choose = (item: ChoosableItem) => {
    if (item.disabled) return;
    close(true);
    if (item.kind === "copy") {
      void copyText(item.text).then((ok) => (ok ? toast.say(item.said ?? `Copied ${item.text}`) : toast.oops("That did not copy. Select it and copy it by hand.")));
    } else if (item.kind === "link") {
      if (item.newTab) window.open(new URL(item.to, window.location.href).href, "_blank", "noopener");
      else void navigate(item.to);
    } else item.onSelect();
  };

  return (
    <Context.Provider value={api}>
      {children}
      {menu && createPortal(<Sheet key={menu.id} shown={menu} onChoose={choose} onClose={() => close(true)} />, menu.home)}
    </Context.Provider>
  );
}

/* ---------- the menu itself ---------- */

function Sheet({ shown, onChoose, onClose }: { shown: Shown; onChoose: (item: ChoosableItem) => void; onClose: () => void }) {
  const { items } = shown;
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef<Array<HTMLDivElement | null>>([]);
  // From the keys the first item is ready to go; from a pointer nothing is lit until it moves.
  const [active, setActive] = useState(() => (shown.how === "keyboard" ? firstFocus(items) : -1));
  const [place, setPlace] = useState<Placement | null>(null);
  const typed = useRef({ text: "", at: 0 });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const size = { width: el.offsetWidth, height: el.offsetHeight };
    setPlace(placeMenu(shown.at, size, { width: window.innerWidth, height: window.innerHeight }));
  }, [shown]);

  // Inside a dialog that is still sliding in, "fixed" can be measured from the dialog: see where it landed and make up the difference.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !place) return;
    const r = el.getBoundingClientRect();
    if (Math.abs(r.left - place.left) > 0.5) el.style.left = `${2 * place.left - r.left}px`;
    if (Math.abs(r.top - place.top) > 0.5) el.style.top = `${2 * place.top - r.top}px`;
  }, [place]);

  useEffect(() => {
    if (!place) return;
    const el = active >= 0 ? rows.current[active] : box.current;
    el?.focus({ preventScroll: true });
    if (active >= 0) el?.scrollIntoView?.({ block: "nearest" });
  }, [active, place]);

  const onKey = (e: ReactKeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        setActive((i) => stepFocus(items, i, 1));
        break;
      case "ArrowUp":
        setActive((i) => stepFocus(items, i, -1));
        break;
      case "Home":
      case "PageUp":
        setActive(firstFocus(items));
        break;
      case "End":
      case "PageDown":
        setActive(lastFocus(items));
        break;
      case "Enter":
      case " ": {
        const item = items[active];
        if (item && isChoosable(item)) onChoose(item);
        break;
      }
      case "Escape":
      case "Tab":
        onClose();
        break;
      default: {
        if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
        const now = performance.now();
        const text = (now - typed.current.at < 600 ? typed.current.text : "") + e.key;
        typed.current = { text, at: now };
        setActive((i) => typeAhead(items, i, text));
      }
    }
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      ref={box}
      role="menu"
      aria-label={shown.label}
      tabIndex={-1}
      data-context-menu=""
      data-no-ledge=""
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
      onPointerLeave={(e) => e.pointerType === "mouse" && setActive(-1)}
      className="fixed left-0 top-0 z-[65] outline-none"
      style={place ? { left: place.left, top: place.top } : { visibility: "hidden" }}
    >
      <MenuCard
        items={items}
        active={active}
        onHover={setActive}
        onChoose={onChoose}
        rowRef={(i, el) => {
          rows.current[i] = el;
        }}
        style={{
          transformOrigin: `${place?.flipX ? "right" : "left"} ${place?.flipY ? "bottom" : "top"}`,
          ...(place?.maxHeight ? { maxHeight: place.maxHeight, overflowY: "auto" } : {}),
        }}
      />
    </div>
  );
}

const ROW = "swipe flex min-h-9 select-none items-center gap-2.5 px-2.5 py-1.5 text-left text-[0.92rem] leading-snug outline-none";

/** The sheet: a marker card like the select menus, its items in runs split by dashed lines. */
function MenuCard({
  items,
  active,
  onHover,
  onChoose,
  rowRef,
  style,
}: {
  items: MenuItem[];
  active: number;
  onHover?: (index: number) => void;
  onChoose?: (item: ChoosableItem) => void;
  rowRef?: (index: number, el: HTMLDivElement | null) => void;
  style?: CSSProperties;
}) {
  const icons = items.some((item) => isChoosable(item) && item.icon);
  return (
    <div
      className="px px-card w-max min-w-[12.5rem] max-w-[min(21rem,calc(100vw-16px))] p-1.5 [--px-c:var(--color-ink)] [--px-d:4px] [--px-dc:var(--color-ink)] motion-safe:animate-[pp-menu-in_120ms_ease-out]"
      style={style}
    >
      {sectionsOf(items).map((section, s) => (
        <Fragment key={s}>
          {s > 0 && <div role="separator" className="mx-1.5 my-1 border-t-2 border-dashed border-rule" />}
          <div role="group" aria-label={section.label ?? undefined}>
            {section.label && (
              <div aria-hidden className="px-2.5 pb-0.5 pt-1 text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-quiet">
                {section.label}
              </div>
            )}
            {section.items.map(({ item, index }) => {
              const off = Boolean(item.disabled);
              const reason = reasonOf(item);
              const danger = item.kind !== "link" && item.kind !== "copy" && item.danger;
              return (
                <div
                  key={index}
                  ref={(el) => rowRef?.(index, el)}
                  role="menuitem"
                  tabIndex={-1}
                  aria-disabled={off || undefined}
                  data-highlighted={active === index ? "" : undefined}
                  onPointerMove={() => active !== index && onHover?.(index)}
                  onClick={() => onChoose?.(item)}
                  className={`${ROW} ${off ? "cursor-not-allowed [--swipe:var(--ui-off)]" : "cursor-pointer"} ${danger ? "text-back-deep [--swipe:var(--color-back-wash)]" : "text-text"}`}
                >
                  {icons && <span className="grid w-[18px] flex-none place-items-center">{item.icon && <PixelIcon name={item.icon} size={16} className={off ? "text-faint" : ""} />}</span>}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate ${off ? "text-faint" : ""}`}>{item.label}</span>
                    {reason && <span className="block text-[0.78rem] text-quiet">{reason}</span>}
                  </span>
                  {item.kind === "link" && item.newTab && <PixelIcon name="external" size={12} className="flex-none text-faint" />}
                  {item.kind !== "link" && item.kind !== "copy" && item.keys && <kbd className="flex-none pl-3 font-mono text-[0.74rem] text-faint">{item.keys}</kbd>}
                </div>
              );
            })}
          </div>
        </Fragment>
      ))}
    </div>
  );
}

/** The menu drawn in place, for the design kit: it does nothing. */
export function MenuPreview({ items, active = -1 }: { items: MenuEntry[]; active?: number }) {
  const tidy = joinMenus([items]);
  return (
    <div aria-hidden inert className="pointer-events-none">
      <MenuCard items={tidy} active={active} />
    </div>
  );
}
