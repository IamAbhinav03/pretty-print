import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { boxClass } from "../fields";
import { PixelIcon } from "../pixel/icons";
import { THEMES, type Theme } from "./themes";
import { useTheme } from "./use-theme";

/*
 * The theme picker, Monkeytype style: a small marker button at the top
 * right of every page. On wider screens it sits on the page and scrolls
 * away with it, so it never covers a table or a toolbar; on phones it is
 * icon only and pinned in the top bar beside Log out (the shell leaves it
 * room). It opens a sheet with a search box and the themes.
 * Hovering a theme, or moving to it with the arrow keys, shows it on the
 * whole page at once; Enter or a click keeps it; Esc or a click outside
 * puts the kept one back.
 */

/** A painter's palette, doodled, with blobs in the theme's own markers. */
export function PaletteDoodle({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" className="wiggle flex-none">
      <path d="M12.2 3.4C6.6 3.2 2.8 7.4 3.1 12.4C3.4 17.6 7.6 21 12.6 20.7C14.6 20.6 15.3 19.3 14.6 17.9C13.9 16.5 14.7 15.2 16.3 15.3C18.6 15.4 20.9 14.6 20.9 11.6C20.8 6.8 17.2 3.6 12.2 3.4Z" fill="var(--color-card)" />
      <circle cx="8" cy="9.4" r="1.7" fill="var(--color-flame)" strokeWidth={1.5} />
      <circle cx="12.6" cy="7.3" r="1.7" fill="var(--color-marker-pink)" strokeWidth={1.5} />
      <circle cx="16.8" cy="9.8" r="1.7" fill="var(--color-marker-mint)" strokeWidth={1.5} />
      <circle cx="7.6" cy="14.4" r="1.7" fill="var(--color-marker-blue)" strokeWidth={1.5} />
    </svg>
  );
}

/** A theme's colours as a little pill in its own paper: main, second and text dots. */
export function ThemeSwatch({ theme, size = "m" }: { theme: Theme; size?: "s" | "m" }) {
  const { bg, main, sub, text } = theme.swatch;
  const dot = size === "s" ? "size-2.5" : "size-3";
  return (
    <span aria-hidden className={`inline-flex flex-none items-center rounded-full ${size === "s" ? "gap-[3px] px-1.5 py-1" : "gap-1 px-[7px] py-[5px]"}`} style={{ background: bg, boxShadow: `0 0 0 1.5px ${text}` }}>
      {[main, sub, text].map((c, i) => (
        <span key={i} className={`${dot} rounded-full`} style={{ background: c, boxShadow: c === text ? undefined : `0 0 0 1.25px ${text}` }} />
      ))}
    </span>
  );
}

export function ThemePicker() {
  const { theme, saved, choose, preview, revert } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const uid = useId();
  const listId = `${uid}-themes`;
  const optionId = (t: Theme) => `${uid}-${t.id}`;

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => THEMES.filter((t) => !q || t.name.toLowerCase().includes(q) || t.id.includes(q) || t.tone === q), [q]);
  const current = shown[Math.min(active, shown.length - 1)];

  function show() {
    setQuery("");
    setActive(Math.max(0, THEMES.indexOf(saved)));
    setOpen(true);
  }

  /** Close, keeping `keep` if given, else putting the kept theme back. */
  function close(keep?: Theme) {
    if (keep) choose(keep.id);
    else revert();
    setOpen(false);
    button.current?.focus();
  }

  // Focus the search box on open and bring the kept theme into view.
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open]);

  // A press anywhere outside closes it and puts the kept theme back.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || button.current?.contains(t)) return;
      revert();
      setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, revert]);

  function move(to: number) {
    if (shown.length === 0) return;
    const i = (to + shown.length) % shown.length;
    setActive(i);
    preview(shown[i]!.id);
    document.getElementById(optionId(shown[i]!))?.scrollIntoView({ block: "nearest" });
  }

  function onKeys(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(Math.min(active, shown.length - 1) + (e.key === "ArrowDown" ? 1 : -1));
    } else if ((e.key === "Home" || e.key === "End") && e.target !== input.current) {
      e.preventDefault();
      move(e.key === "Home" ? 0 : shown.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (current) close(current);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      // Keep focus inside the sheet while it is open.
      const stops = [...(panel.current?.querySelectorAll<HTMLElement>("input, button") ?? [])];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Theme: ${theme.name}`}
        title="Change the colours"
        onClick={() => (open ? close() : show())}
        className={`px px-ink px-press wiggle-on-hover fixed right-3 top-[10px] z-30 inline-flex h-9 min-w-9 items-center justify-center gap-2 bg-card px-2 text-[0.84rem] font-semibold text-text [--px-d:3px] [--px-r:8px] hover:bg-well sm:absolute sm:right-4 sm:top-3 sm:pl-2 sm:pr-3 ${
          open ? "bg-flame-wash [--px-d:1px]" : ""
        }`}
      >
        <PaletteDoodle />
        <span className="hidden sm:inline">{theme.name}</span>
      </button>

      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${uid}-title`}
          onKeyDown={onKeys}
          className="px px-card fixed right-3 top-[3.6rem] z-[65] flex max-h-[calc(100dvh-4.6rem)] w-[min(21rem,calc(100vw-1.5rem))] flex-col p-3 [--px-d:5px] [--px-dc:var(--color-ink)] motion-safe:animate-[px-rise_140ms_ease-out] sm:absolute sm:right-4 sm:top-[3.75rem]"
        >
          <div className="mb-2.5 flex items-center justify-between gap-3 pl-1">
            <h2 id={`${uid}-title`} className="font-hand text-[1.35rem] leading-none text-text">
              <span className="relative isolate inline-block">
                <svg aria-hidden viewBox="0 0 100 12" preserveAspectRatio="none" className="absolute -bottom-[0.14em] left-[-6%] -z-10 h-[0.45em] w-[112%] overflow-visible">
                  <path d="M3 7.5C25 4 50 9.5 72 6.2S92 5 97 6.8" pathLength={1} fill="none" stroke="var(--color-flame)" strokeWidth={9} strokeLinecap="round" className="draw-in" />
                </svg>
                Theme
              </span>
            </h2>
            <button type="button" onClick={() => close()} aria-label="Close" className="grid size-8 place-items-center rounded-[9px_4px_8px_5px/5px_8px_4px_9px] text-quiet hover:bg-text/[0.06] hover:text-text">
              <PixelIcon name="x" size={14} />
            </button>
          </div>

          <label className={`${boxClass()} relative flex h-10 flex-none items-center gap-2 px-3`}>
            <span className="sr-only">Find a theme</span>
            <PixelIcon name="search" size={18} className="text-quiet" />
            <input
              ref={input}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={current ? optionId(current) : undefined}
              autoComplete="off"
              spellCheck={false}
              value={query}
              placeholder="Find a theme"
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
            />
          </label>

          <ul ref={list} id={listId} role="listbox" aria-label="Themes" onMouseLeave={() => revert()} className="-mx-1 mt-2.5 min-h-0 list-none overflow-y-auto overscroll-contain p-1">
            {shown.map((t, i) => {
              const on = t === current;
              const kept = t === saved;
              return (
                <li
                  key={t.id}
                  id={optionId(t)}
                  role="option"
                  aria-selected={on}
                  onMouseEnter={() => {
                    setActive(i);
                    preview(t.id);
                  }}
                  onClick={() => close(t)}
                  className={`flex cursor-pointer items-center gap-2.5 py-2 pl-2 pr-2.5 text-[0.92rem] ${
                    on ? "px bg-flame-wash [--px-b:1.5px] [--px-c:var(--color-ink)] [--px-r:7px]" : "rounded-[9px_4px_8px_5px/5px_8px_4px_9px]"
                  }`}
                >
                  <span className="grid w-4 flex-none place-items-center text-text">{kept && <PixelIcon name="check" size={16} weight={3} label="Your theme" />}</span>
                  <span className={`min-w-0 flex-1 truncate ${kept ? "font-bold" : "font-semibold"} text-text`}>{t.name}</span>
                  <span className="text-[0.72rem] font-medium text-quiet">{t.tone}</span>
                  <ThemeSwatch theme={t} />
                </li>
              );
            })}
            {shown.length === 0 && <li className="px-2 py-4 text-center text-[0.88rem] text-quiet">No theme by that name.</li>}
          </ul>
          <p className="mt-2 border-t-2 border-dashed border-rule px-1 pt-2 text-[0.74rem] text-quiet">
            <span className="font-semibold text-text">↑↓</span> to try one, <span className="font-semibold text-text">Enter</span> to keep it, <span className="font-semibold text-text">Esc</span> to go back.
          </p>
        </div>
      )}
    </>
  );
}

/** The cards on /kit: each theme as a little page, click to keep it. */
export function ThemeCards() {
  const { saved, choose } = useTheme();
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] gap-4">
      {THEMES.map((t) => (
        <button key={t.id} type="button" aria-pressed={t === saved} onClick={() => choose(t.id)} className={`px px-card px-card-hover flex flex-col gap-2.5 p-2.5 text-left ${t === saved ? "[--px-dc:var(--color-flame)] [--px-d:5px]" : ""}`}>
          <MiniPage theme={t} />
          <span className="flex items-center justify-between gap-2 px-0.5">
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 font-semibold leading-tight text-text">
                {t.name}
                {t === saved && <PixelIcon name="check" size={14} weight={3} label="Your theme" />}
              </span>
              <span className="text-[0.74rem] text-quiet">{t.tone}</span>
            </span>
            <ThemeSwatch theme={t} size="s" />
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * A thumbnail of a page in a theme, drawn with the theme's real colours: the
 * wrapper carries data-theme, so the --color-* variables inside it are that
 * theme's. Its sidebar, dotted paper, a sheet and the main button.
 */
function MiniPage({ theme }: { theme: Theme }) {
  const paper: CSSProperties = { background: "radial-gradient(var(--color-dot) 0.9px, transparent 1.1px) 0 0 / 8px 8px var(--color-ground)" };
  return (
    <span data-theme={theme.id} aria-hidden className="flex h-[5.5rem] overflow-hidden rounded-[8px_4px_7px_5px/5px_7px_4px_8px] shadow-[inset_0_0_0_1.5px_var(--color-ink)]" style={paper}>
      <span className="relative w-[24%] flex-none bg-night shadow-[inset_-1.5px_0_0_var(--color-ink),inset_-4px_0_0_var(--color-flame)]">
        <span className="ml-[22%] mt-2.5 block h-1.5 w-1/2 rounded-full bg-flame shadow-[0_0_0_1px_var(--color-on-night)]" />
        <span className="ml-[22%] mt-2 block h-1 w-[45%] rounded-full bg-on-night/60" />
        <span className="ml-[22%] mt-1.5 block h-1 w-[38%] rounded-full bg-on-night/60" />
        <span className="ml-[22%] mt-1.5 block h-1 w-[42%] rounded-full bg-on-night/60" />
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-2 pl-2.5">
        <span className="block h-2 w-1/2 rounded-full bg-text" />
        <span className="flex flex-1 flex-col justify-between rounded-[5px_3px_5px_3px] bg-card p-1.5 shadow-[0_0_0_1.5px_var(--color-ink),2.5px_2.5px_0_1.5px_var(--color-drop)]">
          <span className="flex gap-1">
            <span className="block h-1 w-1/3 rounded-full bg-quiet/70" />
            <span className="block h-1 w-3 rounded-full bg-done" />
          </span>
          <span className="block h-2.5 w-2/5 rounded-[3px] bg-flame shadow-[0_0_0_1.2px_var(--color-ink),1.5px_1.5px_0_1.2px_var(--color-ink)]" />
        </span>
      </span>
    </span>
  );
}
