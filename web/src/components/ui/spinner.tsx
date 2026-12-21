/**
 * Working: a bead of filament laid down, wiped, laid again. With reduced
 * motion it holds still, half-laid, and the label still says what is going on.
 */
export function Spinner({ label = "Working…", className = "" }: { label?: string; className?: string }) {
  return (
    <span role="status" className={`inline-flex items-center gap-[10px] ${className}`}>
      <span
        aria-hidden
        className="relative block h-[12px] w-[52px] overflow-hidden rounded-full border-[3px] border-ink bg-cream-2"
      >
        <span className="ppp-bead absolute inset-y-0 left-0 block w-full bg-cherry-dk" />
      </span>
      <span className="font-mono text-[12px] font-bold uppercase tracking-[0.08em] text-ink-2">{label}</span>
    </span>
  );
}
