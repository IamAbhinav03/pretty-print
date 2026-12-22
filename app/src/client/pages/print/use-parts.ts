import { useCallback, useEffect, useRef, useState } from "react";

import { uploadFile } from "@client/lib/api";
import type { Size3, Upload } from "@shared/api";
import { colourOf } from "@shared/filaments";
import type { ModelFormat } from "@shared/geometry/types";

import { formatOf } from "./words";

/** The most files one print may have. The server says the same. */
export const MAX_PARTS = 20;

/** One file in the composer: it starts going up the moment it is added. */
export type Draft = {
  key: string;
  file: File;
  format: ModelFormat;
  /** The file itself, to draw it without downloading it back. */
  url: string;
  /** How much has gone up, 0 to 1. */
  fraction: number;
  upload: Upload | null;
  /** Why the upload failed. */
  failed: string | null;
  quantity: number;
  material: string | null;
  colourName: string | null;
  /** The weight for `material`, once asked. `grams` is null if it could not be weighed. */
  weight: { material: string; grams: number | null; size: Size3 | null } | null;
  /** Measured from the model itself, in mm. */
  size: Size3 | null;
  /** What the server said was wrong with this part. */
  problem: string | null;
};

export type DraftChange = Partial<Pick<Draft, "quantity" | "material" | "colourName" | "weight" | "size" | "problem">>;

let made = 0;

export function useParts() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const controls = useRef(new Map<string, AbortController>());

  const patch = useCallback((key: string, change: Partial<Draft>) => setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...change } : d))), []);

  const send = useCallback(
    (key: string, file: File) => {
      controls.current.get(key)?.abort();
      const control = new AbortController();
      controls.current.set(key, control);
      uploadFile(file, (fraction) => !control.signal.aborted && patch(key, { fraction }), control.signal).then(
        (upload) => {
          if (control.signal.aborted) return;
          controls.current.delete(key);
          patch(key, { upload, fraction: 1 });
        },
        (error: Error) => {
          if (control.signal.aborted) return;
          controls.current.delete(key);
          patch(key, { failed: error.message, fraction: 0 });
        },
      );
    },
    [patch],
  );

  /** Takes the files it can; says why it left any out. */
  const add = useCallback(
    (files: File[]): string | null => {
      const problems: string[] = [];
      const room = MAX_PARTS - drafts.length;
      const fresh: Draft[] = [];
      for (const file of files) {
        const format = formatOf(file.name);
        if (!format) problems.push(`${file.name} is not an STL or 3MF file.`);
        else if (file.size === 0) problems.push(`${file.name} is empty. Export it again.`);
        else if (fresh.length >= room) {
          problems.push(`One print takes ${MAX_PARTS} files at most.`);
          break;
        } else {
          made += 1;
          fresh.push({
            key: `d${made}`,
            file,
            format,
            url: URL.createObjectURL(file),
            fraction: 0,
            upload: null,
            failed: null,
            quantity: 1,
            material: null,
            colourName: null,
            weight: null,
            size: null,
            problem: null,
          });
        }
      }
      if (fresh.length) {
        setDrafts((list) => [...list, ...fresh]);
        for (const d of fresh) send(d.key, d.file);
      }
      return problems.length ? problems.join(" ") : null;
    },
    [drafts.length, send],
  );

  const change = useCallback(
    (key: string, next: DraftChange) =>
      setDrafts((list) =>
        list.map((d) => {
          if (d.key !== key) return d;
          // Changing what it is clears what the server said; a weight or size arriving does not.
          const touched = next.quantity !== undefined || next.material !== undefined || next.colourName !== undefined;
          const out = { ...d, ...next, problem: "problem" in next ? (next.problem ?? null) : touched ? null : d.problem };
          // A new material keeps the colour only if it comes in it too.
          if (next.material !== undefined && next.material !== d.material && !colourOf(next.material, d.colourName)) out.colourName = null;
          return out;
        }),
      ),
    [],
  );

  const remove = useCallback((key: string) => {
    controls.current.get(key)?.abort();
    controls.current.delete(key);
    setDrafts((list) => {
      const gone = list.find((d) => d.key === key);
      if (gone) URL.revokeObjectURL(gone.url);
      return list.filter((d) => d.key !== key);
    });
  }, []);

  const retry = useCallback(
    (key: string) => {
      const d = drafts.find((x) => x.key === key);
      if (!d) return;
      patch(key, { failed: null, fraction: 0 });
      send(key, d.file);
    },
    [drafts, patch, send],
  );

  /** Start again. The sent files stay on the server; their object URLs are let go by whoever still draws them. */
  const clear = useCallback(() => {
    controls.current.forEach((c) => c.abort());
    controls.current.clear();
    setDrafts([]);
  }, []);

  // Leaving the page mid-upload stops it.
  useEffect(() => {
    const all = controls.current;
    return () => all.forEach((c) => c.abort());
  }, []);

  return { drafts, add, change, remove, retry, clear, setDrafts };
}
