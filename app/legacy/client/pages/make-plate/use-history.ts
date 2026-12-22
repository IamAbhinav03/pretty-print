import { useCallback, useRef, useState } from "react";

import type { Layout } from "@client/pages/plate-builder/layout";

type Step = (layout: Layout) => Layout;

/** The layout, and every layout before it. */
export function useHistory(start: () => Layout) {
  const [{ now, past }, set] = useState(() => ({ now: start(), past: [] as Layout[] }));
  const last = useRef({ key: "", at: 0 });

  /** Changes with the same key in quick succession (holding an arrow key) undo as one. */
  const change = useCallback((step: Step, key = "") => {
    const together = key !== "" && key === last.current.key && Date.now() - last.current.at < 1200;
    last.current = { key, at: Date.now() };
    set((h) => {
      const next = step(h.now);
      return next === h.now ? h : { now: next, past: together ? h.past : [...h.past.slice(-60), h.now] };
    });
  }, []);

  /** A change nobody made by hand, so not one to undo. `forget` drops what came before. */
  const replace = useCallback((step: Step, forget = false) => {
    set((h) => {
      const next = step(h.now);
      return next === h.now && !forget ? h : { now: next, past: forget ? [] : h.past };
    });
  }, []);

  const undo = useCallback(() => {
    last.current.key = "";
    set((h) => (h.past.length ? { now: h.past.at(-1)!, past: h.past.slice(0, -1) } : h));
  }, []);

  return { layout: now, change, replace, undo: past.length ? undo : null };
}
