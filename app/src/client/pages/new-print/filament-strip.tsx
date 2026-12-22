import { FILAMENTS } from "@shared/filaments";

/** One run of the four filaments. Twice over, so it is wider than any screen. */
const Run = ({ hidden }: { hidden?: boolean }) => (
  <ul aria-hidden={hidden} className="m-0 flex flex-none list-none p-0">
    {[...FILAMENTS, ...FILAMENTS].map((f, i) => (
      <li key={i} aria-hidden={i >= FILAMENTS.length} className="flex items-baseline whitespace-nowrap">
        <span className="text-[1.9rem]">{f.label}</span>
        <span className="ml-3.5 text-[1.3rem]">{f.hint}</span>
        <span aria-hidden className="mx-9 size-[14px] self-center rounded-full border-[2.5px] border-ink bg-pink" />
      </li>
    ))}
  </ul>
);

/**
 * What each filament is good for, on a strip of tape across the bottom of the
 * page. Two runs side by side slide by one run's width, so the loop has no seam.
 */
export function FilamentStrip() {
  return (
    <section aria-label="What each filament is good for" className="relative left-1/2 -mb-24 w-screen -translate-x-1/2 overflow-x-clip py-5">
      <div className="-mx-4 -rotate-[1.2deg] border-y-[2.5px] border-ink bg-yellow py-4">
        <div className="shout flex w-max animate-[slide_110s_linear_infinite] hover:[animation-play-state:paused]">
          <Run />
          <Run hidden />
        </div>
      </div>
    </section>
  );
}
