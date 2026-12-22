import { useSyncExternalStore } from "react";

import { themeById, type Theme } from "./themes";

/*
 * The chosen colour theme: kept in localStorage["pp-theme"], shown as
 * data-theme and data-tone on <html> (index.html sets them before the first
 * paint, so there is no flash), and followed across tabs.
 *
 * preview(id) shows a theme on the whole page without keeping it (the
 * picker does this while you hover or arrow through the list); revert()
 * goes back to the saved one; choose(id) keeps it.
 */

export const THEME_KEY = "pp-theme";

type State = { saved: Theme; shown: Theme };

function read(): Theme {
  try {
    return themeById(localStorage.getItem(THEME_KEY));
  } catch {
    // Storage can be off (private mode, blocked cookies): just use the default.
    return themeById(null);
  }
}

let state: State = (() => {
  const saved = typeof window === "undefined" ? themeById(null) : read();
  return { saved, shown: saved };
})();
const listeners = new Set<() => void>();

function paint(theme: Theme) {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.dataset.theme = theme.id;
  html.dataset.tone = theme.tone;
  html.dataset.chrome = theme.chrome;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.meta);
}

function set(next: State) {
  if (next.saved === state.saved && next.shown === state.shown) return;
  state = next;
  paint(state.shown);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

if (typeof window !== "undefined") {
  paint(state.shown);
  // Another tab picked a theme: follow it (unless this tab is mid-preview, which ends anyway on revert).
  window.addEventListener("storage", (e) => {
    if (e.key !== THEME_KEY && e.key !== null) return;
    const saved = read();
    set({ saved, shown: state.shown === state.saved ? saved : state.shown });
  });
}

/** Keep this theme. */
export function chooseTheme(id: string) {
  const theme = themeById(id);
  try {
    localStorage.setItem(THEME_KEY, theme.id);
  } catch {
    // Not kept, but still shown for this visit.
  }
  set({ saved: theme, shown: theme });
}

/** Show a theme on the whole page without keeping it. */
export function previewTheme(id: string) {
  set({ saved: state.saved, shown: themeById(id) });
}

/** Back to the kept theme. */
export function revertTheme() {
  set({ saved: state.saved, shown: state.saved });
}

/**
 * The theme on the page (`theme`, which may be a preview) and the kept one
 * (`saved`), with the ways to change them.
 */
export function useTheme() {
  const now = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
  return { theme: now.shown, saved: now.saved, choose: chooseTheme, preview: previewTheme, revert: revertTheme };
}
