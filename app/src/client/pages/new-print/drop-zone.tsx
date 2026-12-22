import { useEffect, useRef, useState } from "react";

import { Loopy, type Mood } from "@client/components/loopy";
import { Sketch } from "@client/components/sketch";

/** True while a file is being dragged anywhere over the window. Drops land wherever they are let go. */
export function useFileDrop(onFile: (file: File) => void) {
  const [over, setOver] = useState(false);
  const latest = useRef(onFile);
  useEffect(() => {
    latest.current = onFile;
  });
  useEffect(() => {
    // Moving between elements fires leave and enter in pairs; count them.
    let depth = 0;
    const hasFile = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    const enter = (e: DragEvent) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      depth += 1;
      setOver(true);
    };
    const move = (e: DragEvent) => hasFile(e) && e.preventDefault();
    const leave = (e: DragEvent) => {
      if (!hasFile(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setOver(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      const file = e.dataTransfer?.files[0];
      if (file) latest.current(file);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", move);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", move);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);
  return over;
}

/** Loopy, waiting to be fed. The whole sheet is the button. */
export function DropZone({ over, error, onPick }: { over: boolean; error: string | null; onPick: () => void }) {
  const [near, setNear] = useState(false);
  const mood: Mood = over || near ? "hungry" : error ? "sad" : "happy";
  return (
    <Sketch
      as="button"
      type="button"
      onClick={onPick}
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      onFocus={() => setNear(true)}
      onBlur={() => setNear(false)}
      seed="drop zone"
      radius={34}
      dashed
      lineWidth={4}
      paper={over ? "var(--color-highlighter)" : "#fff"}
      className="mx-auto flex w-full max-w-[46rem] flex-col items-center border-0 bg-transparent px-6 pb-10 pt-12 text-center"
    >
      <span className="block" style={{ animation: over ? undefined : "bob 3.2s ease-in-out infinite" }}>
        <Loopy mood={mood} size={230} watching />
      </span>
      <span className="mt-6 block text-[1.6rem] font-extrabold leading-tight">{over ? "Yes, drop it here!" : "Feed me a 3D model"}</span>
      <span className="mt-2 block text-[1.08rem]">Drop an STL or 3MF file here, or tap to choose one.</span>
      {error && !over && (
        <span role="alert" className="mt-4 block max-w-[30rem] font-bold text-oops">
          {error}
        </span>
      )}
    </Sketch>
  );
}

/** Loopy eating the file. The bar fills as it goes up. */
export function Munching({ name, fraction, thread }: { name: string; fraction: number; thread?: string }) {
  const percent = Math.round(fraction * 100);
  return (
    <div className="flex size-full flex-col items-center justify-center gap-4 px-6 text-center">
      <Loopy mood="chewing" size={150} thread={thread} />
      <p className="max-w-full break-words font-bold">Eating {name}</p>
      <Sketch
        shape="pill"
        lineWidth={3}
        boil="always"
        role="progressbar"
        aria-label="Upload"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-[26px] w-full max-w-[18rem] p-[6px]"
      >
        <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${Math.max(6, percent)}%`, background: thread ?? "var(--color-tomato)" }} />
      </Sketch>
    </div>
  );
}
