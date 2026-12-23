import { parse3mf } from "./threemf";
import { parseStl } from "./stl";
import type { LoadedModel, LoadProgress, ModelFormat } from "./types";

/*
 * Fetch-and-parse with a module-level cache: each URL is fetched and parsed
 * once per page load, and every viewer showing it shares the same geometry.
 * The cache owns the geometries; viewers must not dispose them (mount meshes
 * with dispose={null}). The oldest settled entries are dropped (and their GPU
 * buffers freed) once the cache holds more than MAX_ENTRIES models.
 */

type Entry = {
  promise: Promise<LoadedModel>;
  progress: LoadProgress;
  listeners: Set<(progress: LoadProgress) => void>;
  model?: LoadedModel;
};

const MAX_ENTRIES = 24;
const cache = new Map<string, Entry>();

const keyOf = (url: string, format: ModelFormat) => `${format}:${url}`;

export function parseModel(data: ArrayBuffer, format: ModelFormat): LoadedModel {
  return format === "3mf" ? parse3mf(data) : parseStl(data);
}

async function fetchBytes(url: string, report: (progress: LoadProgress) => void): Promise<ArrayBuffer> {
  let response: Response;
  try {
    response = await fetch(url, { credentials: "same-origin" });
  } catch {
    throw new Error(
      url.startsWith("blob:") ? "Couldn't open this file on your computer. Was it moved or changed? Add it again." : "Couldn't reach the server for this model.",
    );
  }
  if (!response.ok) {
    throw new Error(response.status === 404 ? "That model file is gone." : `Couldn't fetch the model (HTTP ${response.status}).`);
  }
  const total = Number(response.headers.get("content-length")) || 0;
  if (!response.body || !total) {
    report({ phase: "fetching", fraction: null });
    return response.arrayBuffer();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    // A compressed response can deliver more bytes than content-length says.
    report({ phase: "fetching", fraction: Math.min(received / total, 0.99) });
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

function trim() {
  if (cache.size <= MAX_ENTRIES) return;
  for (const [key, entry] of cache) {
    if (cache.size <= MAX_ENTRIES) break;
    if (!entry.model) continue;
    // Freed GPU buffers are re-uploaded if a mounted mesh still draws it.
    entry.model.geometry.dispose();
    cache.delete(key);
  }
}

/**
 * Load a model by URL. Resolves to the shared, cached LoadedModel; rejects with
 * an Error whose message is fit to show. A failed load is not cached, so
 * calling again retries.
 */
export function loadModel(url: string, format: ModelFormat, onProgress?: (progress: LoadProgress) => void): Promise<LoadedModel> {
  const key = keyOf(url, format);
  let entry = cache.get(key);
  if (!entry) {
    const listeners = new Set<(progress: LoadProgress) => void>();
    const fresh: Entry = { progress: { phase: "fetching", fraction: 0 }, listeners, promise: Promise.resolve(null as never) };
    const report = (progress: LoadProgress) => {
      fresh.progress = progress;
      for (const listener of listeners) listener(progress);
    };
    fresh.promise = (async () => {
      const data = await fetchBytes(url, report);
      report({ phase: "parsing", fraction: null });
      // Let the "reading the mesh" state paint before the parse blocks the thread.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const model = parseModel(data, format);
      fresh.model = model;
      listeners.clear();
      return model;
    })();
    fresh.promise.catch(() => {
      if (cache.get(key) === fresh) cache.delete(key);
      listeners.clear();
    });
    cache.set(key, fresh);
    entry = fresh;
    trim();
  }
  if (onProgress && !entry.model) {
    entry.listeners.add(onProgress);
    onProgress(entry.progress);
  }
  return entry.promise;
}

/** The model if it is already loaded, for a synchronous first render. */
export function peekModel(url: string, format: ModelFormat): LoadedModel | undefined {
  return cache.get(keyOf(url, format))?.model;
}

/** Stop telling a listener about progress (e.g. on unmount). */
export function unsubscribeProgress(url: string, format: ModelFormat, onProgress: (progress: LoadProgress) => void) {
  cache.get(keyOf(url, format))?.listeners.delete(onProgress);
}

/** Drop a model from the cache and free its GPU buffers, e.g. after its file was replaced. */
export function evictModel(url: string, format: ModelFormat) {
  const key = keyOf(url, format);
  cache.get(key)?.model?.geometry.dispose();
  cache.delete(key);
}
