import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { PixelIcon } from "./pixel/icons";

type Toast = { id: number; text: string; kind: "good" | "bad" | "info" };
type Api = {
  /** Good news. */
  say: (text: string) => void;
  /** Something did not work. Takes an error or words. */
  oops: (what: unknown) => void;
  /** Plain news. */
  note: (text: string) => void;
};

const Context = createContext<Api | null>(null);

/** Short messages that rise from the bottom of the screen and leave by themselves. Click one to dismiss it. */
export function Toaster({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const count = useRef(0);

  const push = useCallback((text: string, kind: Toast["kind"]) => {
    count.current += 1;
    const id = count.current;
    setToasts((list) => [...list.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), Math.max(3500, text.length * 70));
  }, []);

  const api = useMemo<Api>(
    () => ({
      say: (text) => push(text, "good"),
      note: (text) => push(text, "info"),
      oops: (what) => push(what instanceof Error ? what.message : String(what), "bad"),
    }),
    [push],
  );

  return (
    <Context.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed left-1/2 top-[4.5rem] z-[60] flex w-[min(26rem,calc(100vw-2.5rem))] -translate-x-1/2 flex-col items-center gap-2.5 sm:top-5">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.button
              layout
              key={t.id}
              type="button"
              onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))}
              initial={{ y: -24, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -16, opacity: 0, transition: { duration: 0.15 } }}
              transition={{ type: "spring", stiffness: 480, damping: 30 }}
              className="px pointer-events-auto flex w-full items-start gap-3 bg-night px-4 py-3 text-left text-[0.92rem] font-medium leading-snug text-white [--px-b:2px] [--px-c:var(--color-night)] [--px-d:3px] [--px-dc:rgb(23_23_43/0.25)]"
            >
              <span className={`mt-[1px] grid size-5 flex-none place-items-center ${t.kind === "bad" ? "bg-back" : t.kind === "good" ? "bg-done" : "bg-link"}`}>
                <PixelIcon name={t.kind === "bad" ? "x" : t.kind === "good" ? "check" : "info"} size={12} />
              </span>
              <span className="min-w-0 flex-1">{t.text}</span>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </Context.Provider>
  );
}

export function useToast(): Api {
  const api = useContext(Context);
  if (!api) throw new Error("useToast needs <Toaster> above it");
  return api;
}
