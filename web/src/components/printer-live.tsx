import { type ChipTone, ProgressBar } from "@/components/ui";
import type { AmsTray, PrinterState } from "@/lib/bambu/link";
import { formatDuration } from "@/lib/format";

const JOB_WORDS: Record<string, string> = {
  IDLE: "Idle",
  PREPARE: "Preparing",
  RUNNING: "Printing",
  PAUSE: "Paused",
  FINISH: "Finished",
  FAILED: "Failed",
  SLICING: "Slicing on the printer",
};

/** The one-word connection status for a printer card's header. */
export function connectionChip(configured: boolean, state: PrinterState | undefined): { tone: ChipTone; label: string } {
  if (!configured) return { tone: "porcelain", label: "Not set up" };
  if (!state || state.connection === "connecting") return { tone: "sunWash", label: "Connecting" };
  if (state.connection === "error") return { tone: "cherry", label: "Can't connect" };
  if (state.connection === "offline") return { tone: "cream", label: "Offline" };
  const job = state.gcodeState ?? "IDLE";
  if (job === "RUNNING" || job === "PREPARE") return { tone: "sun", label: "Printing" };
  if (job === "PAUSE") return { tone: "sunWash", label: "Paused" };
  if (job === "FAILED") return { tone: "cherry", label: "Print failed" };
  return { tone: "mint", label: "Online" };
}

/** What a connected printer is doing, and what is loaded in its AMS. */
export function PrinterLive({ state }: { state: PrinterState }) {
  if (state.connection === "error") {
    return <p className="m-0 text-[15px] leading-[1.5] text-cherry-dk">{state.error}</p>;
  }
  if (state.connection !== "online") {
    return <p className="m-0 text-[15px] text-ink-2">Waiting for the printer to answer…</p>;
  }
  const job = state.gcodeState ?? "IDLE";
  const busy = job === "RUNNING" || job === "PREPARE" || job === "PAUSE";
  return (
    <div className="flex flex-col gap-[14px]">
      {state.commandsAllowed === false && <DeveloperModeNote />}
      <div className="flex flex-wrap items-baseline justify-between gap-[8px]">
        <span className="font-display text-[20px]">{JOB_WORDS[job] ?? job}</span>
        <span className="font-mono text-[12.5px] uppercase tracking-[0.06em] text-ink-2">
          Nozzle {state.nozzleTemp != null ? Math.round(state.nozzleTemp) : "—"}° · Bed {state.bedTemp != null ? Math.round(state.bedTemp) : "—"}°
        </span>
      </div>
      {busy && (
        <div>
          <ProgressBar value={(state.percent ?? 0) / 100} label={state.subtask ?? "Current print"} showValue />
          <p className="m-0 mt-[6px] font-mono text-[12px] uppercase tracking-[0.06em] text-ink-3">
            Layer {state.layer ?? "—"} of {state.totalLayers ?? "—"} · {state.remainingMinutes != null ? `${formatDuration(state.remainingMinutes * 60)} left` : "time left unknown"}
          </p>
        </div>
      )}
      {state.trays.length > 0 && <AmsTrays trays={state.trays} active={state.trayNow} />}
    </div>
  );
}

/** Shown when the printer will not take unsigned commands. */
export function DeveloperModeNote() {
  return (
    <p className="m-0 rounded-card border-2 border-ink bg-sun-wash px-[12px] py-[8px] text-[14px] leading-[1.45] text-ink">
      <span className="font-bold">Watching only.</span> Developer Mode is off, so the printer will not take prints from here.
      On the printer: Settings → Network → LAN Only Mode on, then Developer Mode on.
    </p>
  );
}

/** "A1", "HT1", "Ext", or "Ext L"/"Ext R" on two-extruder printers. */
export function trayLabel(tray: AmsTray, trays: AmsTray[]) {
  if (tray.unit < 0) {
    const twoSpools = trays.filter((t) => t.unit < 0).length > 1 || tray.index === 254 && tray.extruder === 1;
    return twoSpools ? (tray.index === 254 ? "Ext L" : "Ext R") : "Ext";
  }
  if (tray.unit >= 128) return `HT${tray.unit - 127}`;
  return `${String.fromCharCode(65 + tray.unit)}${tray.slot + 1}`;
}

export function AmsTrays({ trays, active, selected, onSelect }: { trays: AmsTray[]; active?: number | null; selected?: number | null; onSelect?: (index: number) => void }) {
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-[8px] p-0 sm:grid-cols-4" aria-label="Loaded filament">
      {trays.map((tray) => {
        const label = trayLabel(tray, trays);
        const isSelected = selected === tray.index;
        const body = (
          <>
            <span
              aria-hidden
              className="h-[26px] w-[26px] flex-none rounded-full border-[3px] border-ink"
              style={{ background: tray.colour ?? "repeating-linear-gradient(45deg,#f6e7ce 0 4px,#fff 4px 8px)" }}
            />
            <span className="min-w-0 leading-tight">
              <span className="block font-mono text-[11.5px] font-bold uppercase tracking-[0.06em] text-ink-3">
                {label}
                {active === tray.index ? " · in use" : ""}
              </span>
              <span className="block truncate text-[14px] font-bold">{tray.type ?? "Empty"}</span>
              {tray.remain != null && <span className="block text-[12px] text-ink-2">{tray.remain}% left</span>}
            </span>
          </>
        );
        const cls = `flex w-full items-center gap-[8px] rounded-card border-2 px-[8px] py-[6px] text-left text-ink ${
          isSelected ? "border-ink bg-sun shadow-stamp-sm" : "border-ink bg-porcelain"
        }`;
        return (
          <li key={tray.index}>
            {onSelect ? (
              <button type="button" disabled={!tray.type} aria-pressed={isSelected} onClick={() => onSelect(tray.index)} className={`${cls} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 hover:enabled:bg-sun-wash`}>
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
