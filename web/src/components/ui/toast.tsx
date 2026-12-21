"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export type ToastTone = "info" | "good" | "warn" | "error";

type ToastItem = { id: number; message: ReactNode; tone: ToastTone };

type ToastApi = {
  toast: (message: ReactNode, options?: { tone?: ToastTone; durationMs?: number }) => void;
};

/** Each tone has a fill AND a word, so the colour is never the only signal. */
const SKIN: Record<ToastTone, { fill: string; word: string }> = {
  info: { fill: "bg-sun text-ink", word: "Note" },
  good: { fill: "bg-mint text-ink", word: "Done" },
  warn: { fill: "bg-sun-wash text-ink", word: "Heads up" },
  error: { fill: "bg-cherry-dk text-cream", word: "Problem" },
};

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Toasts: order-up slips that pop at the bottom centre, stack, and clear
 * themselves (3.5s, errors 6s). Announced politely to screen readers.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback<ToastApi["toast"]>(
    (message, options = {}) => {
      const tone = options.tone ?? "info";
      const id = nextId.current++;
      setItems((list) => [...list.slice(-3), { id, message, tone }]);
      const duration = options.durationMs ?? (tone === "error" ? 6000 : 3500);
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-[24px] z-[60] flex flex-col items-center gap-[10px] px-[16px]"
      >
        {items.map((item) => {
          const skin = SKIN[item.tone];
          return (
            <div
              key={item.id}
              role={item.tone === "error" ? "alert" : "status"}
              className={`ppp-toast pointer-events-auto flex max-w-[min(560px,92vw)] items-center gap-[12px] rounded-chip border-[3px] border-ink py-[10px] pl-[20px] pr-[10px] shadow-stamp-lg ${skin.fill}`}
            >
              <span className="flex-none font-mono text-[11.5px] font-bold uppercase tracking-[0.12em] opacity-80">
                {skin.word}
              </span>
              <span className="min-w-0 text-[15px] font-bold leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss"
                className="flex h-[28px] w-[28px] flex-none items-center justify-center rounded-full border-2 border-current font-mono text-[14px] font-bold opacity-80 hover:opacity-100"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>");
  return api;
}
