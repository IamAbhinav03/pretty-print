import { useState } from "react";

import { Button } from "@client/components/button";
import { Scrap, Scribble } from "@client/components/doodles";
import { Loopy } from "@client/components/loopy";
import { Sketch } from "@client/components/sketch";

import { FilamentStrip } from "./filament-strip";

type StartProps = { /** A file is being dragged over the window. */ over: boolean; error: string | null; onPick: () => void };

/** Before there is a file: what this is on the left, where to drop it on the right. */
export function Start({ over, error, onPick }: StartProps) {
  return (
    <>
      <section className="grid items-center gap-x-14 gap-y-12 py-12 lg:min-h-[calc(100dvh-13rem)] lg:grid-cols-[1.08fr_1fr] lg:py-[4.6rem]">
        <div className="relative">
          <h1 className="text-[clamp(3.1rem,7.6vw,5.9rem)] leading-[1.02]">
            What shall we <Scribble>print</Scribble>?
          </h1>
          <p className="mt-9 max-w-[30rem] text-[1.25rem] text-pencil">Send in an STL or 3MF file, then pick a filament and a colour. It joins the queue, and My prints shows you how it is doing.</p>
          <div className="mt-8 flex items-center gap-9">
            <Button kind="main" size="l" icon="file" onClick={onPick}>
              Choose a file
            </Button>
            <Scrap name="spark" colour="var(--color-orange)" turn={8} />
          </div>
          {error && !over && (
            <p role="alert" className="mt-6 max-w-[30rem] font-bold text-oops">
              {error}
            </p>
          )}
        </div>
        <DropSheet over={over} error={error} onPick={onPick} />
      </section>
      <FilamentStrip />
    </>
  );
}

/** The sheet to drop a file on. Pressing it opens the file picker too, but the button next to it is the one to tab to. */
function DropSheet({ over, error, onPick }: StartProps) {
  const [near, setNear] = useState(false);
  return (
    <div className="relative mx-auto w-full max-w-[33rem] rotate-[1.8deg]">
      <Scrap name="nozzle" colour="var(--color-mint)" turn={-10} className="absolute -left-6 -top-[3.7rem] hidden lg:block" />
      <Sketch
        as="button"
        type="button"
        tabIndex={-1}
        aria-hidden
        onClick={onPick}
        onPointerEnter={() => setNear(true)}
        onPointerLeave={() => setNear(false)}
        seed="drop sheet"
        radius={18}
        shadow={10}
        fill={over ? "var(--color-yellow)" : undefined}
        className="lift block w-full border-0 bg-transparent p-4 sm:p-5"
      >
        <Sketch as="span" seed="drop here" radius={14} dashed fill="none" className="flex min-h-[19rem] flex-col items-center justify-center px-5 py-9 text-center lg:min-h-[23.5rem]">
          <Loopy mood={over || near ? "hungry" : error ? "sad" : "happy"} size={196} watching />
          <span className="mt-7 block text-[2.1rem] font-extrabold leading-tight tracking-[-0.02em]">{over ? "Let go to drop it" : "Drop it here"}</span>
          <span className="mt-1.5 block text-[1.1rem] text-pencil">{over ? "\u00a0" : "or press to choose a file"}</span>
        </Sketch>
      </Sketch>
    </div>
  );
}
