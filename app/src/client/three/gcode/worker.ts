/**
 * Loads a sliced plate for the preview, off the main thread: fetches the
 * plate's 3MF, unzips its G-code, parses it, and hands back the toolpaths
 * as transferable buffers. Says how far it has got as it goes.
 *
 *   in:  { url }
 *   out: { type: "progress", phase, fraction } … then { type: "done", toolpaths } or { type: "error", message, status }
 */
import { unzipSync } from "fflate";

import { buffersOf, createParser } from "./parse";

export type LoadPhase = "download" | "unzip" | "parse";

export type WorkerOut =
  | { type: "progress"; phase: LoadPhase; fraction: number }
  | { type: "done"; toolpaths: import("./parse").Toolpaths }
  | { type: "error"; message: string; status?: number };

type Scope = {
  postMessage(message: WorkerOut, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<{ url: string }>) => void): void;
};
const scope = self as unknown as Scope;

const say = (phase: LoadPhase, fraction: number) => scope.postMessage({ type: "progress", phase, fraction: Math.max(0, Math.min(1, fraction)) });

async function download(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw Object.assign(new Error(res.status === 404 ? "This plate has no sliced file yet." : `The file did not come (${res.status}).`), { status: res.status });
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  let told = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total && got - told > total / 50) {
      told = got;
      say("download", got / total);
    }
  }
  const all = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return all;
}

/** The plate's G-code inside the 3MF: plate_1, or the first plate there is. */
function gcodeIn(zip: Uint8Array): Uint8Array {
  const files = unzipSync(zip, { filter: (f) => /^Metadata\/plate_\d+\.gcode$/.test(f.name) });
  const name = files["Metadata/plate_1.gcode"] ? "Metadata/plate_1.gcode" : Object.keys(files).sort()[0];
  if (!name) throw new Error("There is no G-code in this file.");
  return files[name]!;
}

const PIECE = 1 << 20;

scope.addEventListener("message", async (event) => {
  try {
    say("download", 0);
    const zip = await download(event.data.url);
    say("unzip", 0);
    const gcode = gcodeIn(zip);
    say("parse", 0);
    const parser = createParser();
    const decoder = new TextDecoder();
    for (let at = 0; at < gcode.length; at += PIECE) {
      const end = Math.min(gcode.length, at + PIECE);
      parser.feed(decoder.decode(gcode.subarray(at, end), { stream: end < gcode.length }));
      say("parse", end / gcode.length);
    }
    const toolpaths = parser.finish();
    scope.postMessage({ type: "done", toolpaths }, buffersOf(toolpaths));
  } catch (error) {
    const e = error as Error & { status?: number };
    scope.postMessage({ type: "error", message: e.message || "The sliced file could not be read.", status: e.status });
  }
});
