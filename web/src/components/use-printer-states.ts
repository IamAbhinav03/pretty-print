"use client";

import { useEffect, useState } from "react";

import type { PrinterState } from "@/lib/bambu/link";

/** Polls the live printer states while the page is visible. */
export function usePrinterStates(everyMs = 3000) {
  const [states, setStates] = useState<Record<number, PrinterState>>({});
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch("/api/printers/status", { cache: "no-store" });
          if (res.ok && !stopped) setStates(await res.json());
        } catch {}
      }
      if (!stopped) timer = setTimeout(tick, everyMs);
    };
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [everyMs]);
  return states;
}
