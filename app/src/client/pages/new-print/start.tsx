import { useState } from "react";

import { Button } from "@client/components/button";
import { Scribble } from "@client/components/doodles";
import { Otto } from "@client/components/otto";
import { Sheet } from "@client/components/sheet";

type StartProps = { /** A file is being dragged over the window. */ over: boolean; error: string | null; onPick: () => void };

/** Before there is a file: what this is on the left, where to drop it on the right. */
export function Start({ over, error, onPick }: StartProps) {
  return (
    <section className="grid items-center gap-x-16 gap-y-10 py-10 lg:-mb-20 lg:min-h-[calc(100dvh-6.25rem)] lg:grid-cols-[1fr_1.05fr] lg:py-12">
      <div>
        <h1 className="text-[clamp(2.7rem,6vw,4.4rem)] leading-[1.06]">
          What shall we <Scribble>print</Scribble>?
        </h1>
        <p className="mt-8 max-w-[29rem] text-[1.15rem] text-pencil">Send in an STL or 3MF file, then pick a filament and a colour. You can follow it in My prints.</p>
        <Button kind="main" size="l" icon="file" onClick={onPick} className="mt-7">
          Choose a file
        </Button>
        {error && !over && (
          <p role="alert" className="mt-5 max-w-[29rem] font-semibold text-oops">
            {error}
          </p>
        )}
      </div>
      <DropSheet over={over} error={error} onPick={onPick} />
    </section>
  );
}

/** The sheet to drop a file on. Pressing it opens the file picker too, but the button next to it is the one to tab to. */
function DropSheet({ over, error, onPick }: StartProps) {
  const [near, setNear] = useState(false);
  return (
    <Sheet
      as="button"
      type="button"
      tabIndex={-1}
      aria-hidden
      onClick={onPick}
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      radius={16}
      shadow={6}
      className="lift block w-full border-0 bg-transparent p-3.5"
    >
      <Sheet
        as="span"
        radius={10}
        dashed
        line={over ? "var(--color-ink)" : "#9d98b8"}
        fill={over ? "#cdf2e8" : "#eef1ff"}
        className="squared flex min-h-[19rem] flex-col items-center justify-center px-5 py-9 text-center lg:min-h-[25rem]"
      >
        <Otto mood={over || near ? "hungry" : error ? "sad" : "happy"} size={248} watching />
        <span className="display mt-7 block text-[1.6rem]">{over ? "Let go to drop it" : "Drop your file here"}</span>
        <span className="mt-1 block text-pencil">{over ? "\u00a0" : "or click to choose one"}</span>
      </Sheet>
    </Sheet>
  );
}
