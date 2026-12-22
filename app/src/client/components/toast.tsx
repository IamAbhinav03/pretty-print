import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { Doodle } from "./doodles";
import { Sketch } from "./sketch";

type Said = { id: number; text: string; bad: boolean };
type Say = {
  /** Good news, or just news. */
  say: (text: string) => void;
  /** Something did not work. Takes an error or words. */
  oops: (what: unknown) => void;
};

const Context = createContext<Say | null>(null);

/** Short notes stuck to the corner of the page for a moment. Click one to peel it off. */
export function Notes({ children }: { children: ReactNode }) {
  const [said, setSaid] = useState<Said | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const count = useRef(0);

  const show = useCallback((text: string, bad: boolean) => {
    clearTimeout(timer.current);
    count.current += 1;
    setSaid({ id: count.current, text, bad });
    timer.current = setTimeout(() => setSaid(null), Math.max(3600, text.length * 75));
  }, []);

  const value = useMemo<Say>(
    () => ({
      say: (text) => show(text, false),
      oops: (what) => show(what instanceof Error ? what.message : String(what), true),
    }),
    [show],
  );

  return (
    <Context.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-6 z-[60] flex justify-center sm:inset-x-auto sm:left-7">
        <AnimatePresence mode="popLayout">
          {said && (
            <motion.button
              key={said.id}
              type="button"
              onClick={() => setSaid(null)}
              initial={{ y: 90, rotate: 5, opacity: 0 }}
              animate={{ y: 0, rotate: -1.5, opacity: 1 }}
              exit={{ y: 60, opacity: 0, transition: { duration: 0.18, ease: "easeIn" } }}
              transition={{ type: "spring", stiffness: 380, damping: 26 }}
              className="pointer-events-auto max-w-[min(26rem,100%)] border-0 bg-transparent p-0 text-left text-ink"
            >
              <Sketch radius={10} shadow={5} fill={said.bad ? "#ff8f8f" : "var(--color-yellow)"} className="flex items-center gap-3 px-5 py-3.5 font-bold leading-snug">
                <Doodle name={said.bad ? "zap" : "check"} size={26} weight={3} />
                {said.text}
              </Sketch>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </Context.Provider>
  );
}

export function useNotes(): Say {
  const value = useContext(Context);
  if (!value) throw new Error("useNotes needs <Notes> above it");
  return value;
}
