import type { Toolpaths } from "./parse";
import type { LoadPhase, WorkerOut } from "./worker";

/*
 * Loading a sliced plate's toolpaths, in a worker. The last two stay in
 * memory, so switching between Model and Sliced, or between tabs, does not
 * fetch and parse again.
 */

/** How much of the bar each phase gets. */
const SHARE: Record<LoadPhase, [number, number]> = { download: [0, 0.3], unzip: [0.3, 0.38], parse: [0.38, 1] };

export class LoadError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

type Listener = (fraction: number, phase: LoadPhase) => void;
type Entry = { promise: Promise<Toolpaths>; listeners: Set<Listener> };

const kept = new Map<string, Entry>();
const KEEP = 2;

function start(url: string, listeners: Set<Listener>): Promise<Toolpaths> {
  return new Promise<Toolpaths>((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "sliced-preview" });
    worker.addEventListener("message", (event: MessageEvent<WorkerOut>) => {
      const m = event.data;
      if (m.type === "progress") {
        const [from, to] = SHARE[m.phase];
        for (const tell of listeners) tell(from + (to - from) * m.fraction, m.phase);
        return;
      }
      worker.terminate();
      listeners.clear();
      if (m.type === "done") resolve(m.toolpaths);
      else reject(new LoadError(m.message, m.status));
    });
    worker.addEventListener("error", (event) => {
      worker.terminate();
      listeners.clear();
      reject(new LoadError(event.message || "The preview could not start."));
    });
    worker.postMessage({ url });
  });
}

/**
 * The toolpaths of the file at `url`, by `key` (change the key when the file
 * changes). `onProgress` hears 0–1 and what is happening until it is loaded,
 * or until `stop` is called.
 */
export function loadToolpaths(url: string, key: string, onProgress: Listener): { promise: Promise<Toolpaths>; stop: () => void } {
  let entry = kept.get(key);
  if (entry) {
    // Most recently used goes last.
    kept.delete(key);
    kept.set(key, entry);
  } else {
    const listeners = new Set<Listener>();
    entry = { promise: start(url, listeners), listeners };
    const made = entry;
    kept.set(key, made);
    // A failed load is not kept: the next try starts afresh.
    made.promise.catch(() => kept.get(key) === made && kept.delete(key));
    while (kept.size > KEEP) kept.delete(kept.keys().next().value!);
  }
  const { listeners, promise } = entry;
  listeners.add(onProgress);
  return { promise, stop: () => listeners.delete(onProgress) };
}
