import { useCallback, useEffect, useRef, useState } from "react";

import { uploadFile } from "@client/lib/data";
import { loadModel } from "@shared/geometry/load";
import type { LoadedModel, ModelFormat } from "@shared/geometry/types";
import type { Upload } from "@shared/api";

export type ModelFile = {
  file: File;
  format: ModelFormat;
  /** The file itself, for drawing it without downloading it back. */
  url: string;
  /** Settles when the upload does. Sending waits for it. */
  uploading: Promise<Upload>;
};

const formatOf = (name: string): ModelFormat | null => (/\.stl$/i.test(name) ? "stl" : /\.3mf$/i.test(name) ? "3mf" : null);

/** The chosen file: it starts going up the moment it is chosen. */
export function useModelFile() {
  const [chosen, setChosen] = useState<ModelFile | null>(null);
  const [fraction, setFraction] = useState(0);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef<AbortController>(undefined);

  const clear = useCallback((why: string | null = null) => {
    stop.current?.abort();
    setChosen(null);
    setUpload(null);
    setFraction(0);
    setError(why);
  }, []);

  /** Returns false, with the reason in `error`, if this file cannot be printed. */
  const choose = useCallback(
    (file: File): boolean => {
      const format = formatOf(file.name);
      const problem = !format ? `${file.name} is not an STL or 3MF file. Save it as one of those and try again.` : file.size === 0 ? `${file.name} is empty. Export it again.` : null;
      if (problem) {
        setError(problem);
        return false;
      }
      stop.current?.abort();
      const control = new AbortController();
      stop.current = control;
      const url = URL.createObjectURL(file);
      const uploading = uploadFile(file, setFraction, control.signal);
      setChosen({ file, format: format!, url, uploading });
      setUpload(null);
      setFraction(0);
      setError(null);
      // Start reading it now, so the drawing is ready when the upload is.
      loadModel(url, format!).catch(() => {});
      uploading.then(
        (done) => !control.signal.aborted && setUpload(done),
        (e: Error) => !control.signal.aborted && clear(e.message),
      );
      return true;
    },
    [clear],
  );

  // Leaving the page mid-upload stops it. A finished one is left alone.
  useEffect(() => () => stop.current?.abort(), []);

  return { chosen, upload, fraction, error, choose, setError };
}

/** Everything the model measures, in mm. */
export const sizeOf = (model: LoadedModel) => {
  const [x, y, z] = model.bounds.size;
  return { x, y, z };
};
