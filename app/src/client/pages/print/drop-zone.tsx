import { useEffect, useRef, useState } from "react";

import { PixelIcon } from "@client/ui/pixel/icons";

/** True while files are dragged anywhere over the window. Drops land wherever they are let go. */
export function useWindowDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    // Moving between elements fires leave and enter in pairs; count them.
    let depth = 0;
    const hasFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth += 1;
      setOver(true);
    };
    const move = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setOver(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) latest.current(files);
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

/** The place to drop files, or click to pick them. Smaller once some are in. */
export function DropZone({ over, compact, disabled, error, onFiles }: { over: boolean; compact: boolean; disabled?: boolean; error: string | null; onFiles: (files: File[]) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-2">
      <input
        ref={picker}
        type="file"
        multiple
        accept=".stl,.3mf"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        data-testid="file-input"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // Lets the same file be picked again.
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => picker.current?.click()}
        aria-describedby={error ? "drop-error" : undefined}
        className={`group flex w-full items-center border-2 border-dashed text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
          compact ? "gap-3 px-4 py-3" : "flex-col justify-center gap-3 px-6 py-9 text-center"
        } ${over ? "border-link bg-link-wash" : "border-[#c9c6da] bg-well hover:border-[#a9a6bf] hover:bg-[#f4f3f9]"}`}
      >
        <span className={`px grid flex-none place-items-center bg-card [--px-c:var(--color-rule)] ${compact ? "size-10" : "size-14"} ${over ? "text-link" : "text-text"}`}>
          <PixelIcon name={over ? "down" : compact ? "plus" : "upload"} size={compact ? 18 : 24} />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-text">{over ? "Drop to add them" : compact ? "Add more files" : "Drop STL or 3MF files here"}</span>
          <span className="block text-[0.86rem] text-quiet">{compact ? "Drop them anywhere, or click to browse" : "or click to browse. Several at once is fine."}</span>
        </span>
      </button>
      {error && (
        <p id="drop-error" role="alert" className="flex items-start gap-1.5 text-[0.86rem] font-medium text-back-deep">
          <PixelIcon name="warning" size={12} className="mt-[3px] flex-none" />
          {error}
        </p>
      )}
    </div>
  );
}
