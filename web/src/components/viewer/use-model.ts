"use client";

import { useCallback, useEffect, useState } from "react";
import { loadModel, peekModel, unsubscribeProgress } from "@/lib/geometry/load";
import type { LoadedModel, LoadProgress, ModelFormat } from "@/lib/geometry/types";

export type ModelState =
  | { status: "loading"; progress: LoadProgress }
  | { status: "ready"; model: LoadedModel }
  | { status: "error"; message: string };

const STARTING: ModelState = { status: "loading", progress: { phase: "fetching", fraction: 0 } };

function messageOf(error: unknown) {
  return error instanceof Error && error.message ? error.message : "Something went wrong reading that model.";
}

/** Load one model through the shared cache. `retry()` tries again after an error. */
export function useModel(url: string, format: ModelFormat): ModelState & { retry: () => void } {
  const key = `${format}:${url}`;
  const [attempt, setAttempt] = useState(0);
  const [store, setStore] = useState<{ key: string; attempt: number; state: ModelState } | null>(null);

  useEffect(() => {
    let live = true;
    const onProgress = (progress: LoadProgress) => {
      if (live) setStore({ key, attempt, state: { status: "loading", progress } });
    };
    loadModel(url, format, onProgress).then(
      (model) => live && setStore({ key, attempt, state: { status: "ready", model } }),
      (error: unknown) => live && setStore({ key, attempt, state: { status: "error", message: messageOf(error) } }),
    );
    return () => {
      live = false;
      unsubscribeProgress(url, format, onProgress);
    };
  }, [url, format, key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (store && store.key === key && store.attempt === attempt) return { ...store.state, retry };
  const cached = peekModel(url, format);
  return { ...(cached ? { status: "ready", model: cached } : STARTING), retry };
}

export type ModelSource = { url: string; format: ModelFormat };

/** Load several models at once. Returns states keyed by `${format}:${url}`. */
export function useModels(sources: ModelSource[]): Record<string, ModelState> {
  const signature = sources.map((source) => `${source.format}:${source.url}`).join("\n");
  const [states, setStates] = useState<Record<string, ModelState>>({});

  useEffect(() => {
    let live = true;
    const unique = [...new Set(signature ? signature.split("\n") : [])];
    const subscriptions: Array<() => void> = [];
    for (const key of unique) {
      const split = key.indexOf(":");
      const format = key.slice(0, split) as ModelFormat;
      const url = key.slice(split + 1);
      if (peekModel(url, format)) continue;
      const onProgress = (progress: LoadProgress) => {
        if (live) setStates((prev) => ({ ...prev, [key]: { status: "loading", progress } }));
      };
      loadModel(url, format, onProgress).then(
        (model) => live && setStates((prev) => ({ ...prev, [key]: { status: "ready", model } })),
        (error: unknown) => live && setStates((prev) => ({ ...prev, [key]: { status: "error", message: messageOf(error) } })),
      );
      subscriptions.push(() => unsubscribeProgress(url, format, onProgress));
    }
    return () => {
      live = false;
      subscriptions.forEach((stop) => stop());
    };
  }, [signature]);

  const out: Record<string, ModelState> = {};
  for (const source of sources) {
    const key = `${source.format}:${source.url}`;
    const cached = peekModel(source.url, source.format);
    out[key] = cached ? { status: "ready", model: cached } : (states[key] ?? STARTING);
  }
  return out;
}
