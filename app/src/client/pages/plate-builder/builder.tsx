import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";

import { RequestError, savePlatePicture, useCreatePlates, useUpdatePlate } from "@client/lib/api";
import { drawMissingPart } from "@client/lib/pictures";
import { drawPlate } from "@client/three/picture";
import { useModels } from "@client/three/use-model";
import { Button, IconButton } from "@client/ui/button";
import { cheerBuddy, sadBuddy } from "@client/ui/creature";
import { Dialog } from "@client/ui/overlay";
import { FilamentChip, type Thumbable } from "@client/ui/part-thumb";
import { PixelIcon } from "@client/ui/pixel/icons";
import { EmptyState } from "@client/ui/scene";
import { Page } from "@client/ui/shell";
import { Card } from "@client/ui/surface";
import { Tabs } from "@client/ui/tabs";
import { useToast } from "@client/ui/toast";
import type { NewPlateInput, PartView, PlateDetail, PrintOptions } from "@shared/api";
import type { SupportPaint } from "@shared/geometry/paint";
import { matrixOf } from "@shared/geometry/placement";
import { PRINTER_BEDS } from "@shared/geometry/printers";
import type { Quat, Vec2 } from "@shared/geometry/types";

import type { Tool } from "./bubble";
import { startChoices, type Choices } from "./choices";
import { useHistory } from "./use-history";
import { TROUBLE_WORD, addCopies, misfits, moveTo, placeAll, refit, removeCopies, settle, startLayout, tidy, troubles, turn, whyNot, type Models, type StartPart } from "./layout";
import { ObjectList, type ObjectRow } from "./objects";
import { Panel } from "./panel";
import { Picker, type Offer, type Pick } from "./picker";
import { Stage } from "./stage";

/** A part the builder can place, and the copy numbers it may use: waiting ones, plus the plate's own when editing. */
export type Known = { part: PartView; jobTitle: string; tab: string; pool: number[] };

export type TabStart = { key: string; material: string; colourName: string; colourHex: string; parts: StartPart[]; choices?: Choices };

export type Start = { plate?: PlateDetail; tabs: TabStart[]; known: Known[]; skipped: string[] };

/** The copy numbers of a part still waiting (its copies list puts them last). */
export function waitingNumbers(part: PartView): number[] {
  const listed = part.copies.flatMap((c, i) => (c.state === "waiting" ? [i + 1] : []));
  if (listed.length || part.counts.waiting === 0) return listed;
  return Array.from({ length: part.counts.waiting }, (_, k) => part.quantity - part.counts.waiting + k + 1);
}

/** A ghost button that cannot be pressed just fades, without the grey box. */
const QUIET_OFF = "disabled:bg-transparent! disabled:shadow-none! disabled:opacity-60";

const thumbOf = (part: PartView): Thumbable => ({ id: part.id, title: part.modelName, pictureUrl: part.pictureUrl, colourHex: part.colourHex });

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Typing somewhere, or in a dialog or menu: leave the keys alone. */
function busyElsewhere(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="menu"], [role="combobox"]'));
}

export function Builder({ start, options, live, onReload }: { start: Start; options: PrintOptions; live: Map<string, PartView>; onReload: () => void }) {
  const editing = start.plate ?? null;
  const go = useNavigate();
  const toast = useToast();
  const client = useQueryClient();
  const create = useCreatePlates();
  const update = useUpdatePlate();

  const tabs = start.tabs;
  const [tab, setTab] = useState(tabs[0]!.key);
  const here = tabs.find((t) => t.key === tab) ?? tabs[0]!;
  const [known, setKnown] = useState(() => new Map(start.known.map((k) => [k.part.id, k])));
  const partOf = (id: string) => live.get(id) ?? known.get(id)?.part;

  /* ----- each tab's printer and settings ----- */

  const [choices, setChoices] = useState<Record<string, Choices>>(() =>
    Object.fromEntries(
      tabs.map((t) => [
        t.key,
        t.choices ??
          startChoices(
            options,
            t.material,
            t.parts.map((p) => ({ size: known.get(p.id)?.part.size ?? null, copies: typeof p.copies === "number" ? p.copies : p.copies.length })),
          ),
      ]),
    ),
  );
  const printerOf = (key: string) => options.find((p) => p.code === choices[key]?.printerCode) ?? options[0]!;
  const bedOf = (key: string) => PRINTER_BEDS[printerOf(key).bed];

  /* ----- the models ----- */

  const sources = useMemo(() => [...known.values()].map((k) => ({ url: k.part.meshUrl, format: "stl" as const })), [known]);
  const states = useModels(sources);
  const models: Models = {};
  const broken = new Set<string>();
  for (const k of known.values()) {
    const state = states[`stl:${k.part.meshUrl}`];
    if (state?.status === "ready") models[k.part.id] = state.model;
    if (state?.status === "error") broken.add(k.part.id);
  }
  const loaded = Object.keys(models).sort().join();

  /* ----- what is on each plate ----- */

  const { layouts, change, replace, replaceAll, undo, redo, canUndo, canRedo } = useHistory(() => Object.fromEntries(tabs.map((t) => [t.key, startLayout(t.parts)])));
  // Spots for copies without one, once a tab's models have all loaded (or the one holding it up is removed).
  useEffect(() => replaceAll((l, key) => settle(l, models, bedOf(key))), [loaded, layouts, replaceAll]);

  const checks = useMemo(
    () =>
      Object.fromEntries(
        tabs.map((t) => {
          const placed = placeAll(layouts[t.key]!, models);
          const trouble = troubles(placed, bedOf(t.key));
          return [t.key, { placed, trouble, advice: whyNot(trouble, printerOf(t.key).name) }];
        }),
      ),
    [layouts, loaded, choices],
  );

  const layout = layouts[tab]!;
  const { placed, trouble, advice } = checks[tab]!;
  const bed = bedOf(tab);
  const printer = printerOf(tab);
  // The copies of the first part whose file would not open: the plate cannot be laid out round them.
  const unreadable = layout.copies.filter((c) => c.partId === layout.copies.find((x) => broken.has(x.partId))?.partId);
  const waitingHere = !unreadable.length && placed.length < layout.copies.length;

  /* ----- picking ----- */

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [tool, setTool] = useState<Tool | null>(null);
  const ids = useMemo(() => new Set(layout.copies.map((c) => c.id)), [layout]);
  // Undo can take a picked object away.
  const picked = useMemo(() => new Set([...selected].filter((id) => ids.has(id))), [selected, ids]);
  useEffect(() => {
    if (picked.size !== 1) setTool(null);
  }, [picked.size]);

  const pick = useCallback((id: string | null, adding = false) => {
    setSelected((before) => {
      if (!id) return new Set();
      if (!adding) return new Set([id]);
      const next = new Set(before);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const switchTab = (key: string) => {
    setTab(key);
    setSelected(new Set());
    setTool(null);
  };

  /* ----- changing the plate ----- */

  const remove = (gone: string[]) => {
    if (!gone.length) return;
    change(tab, (l) => removeCopies(l, gone));
    setSelected(new Set());
    setTool(null);
    const one = gone.length === 1;
    toast.note(
      `${plural(gone.length, "object")} off the plate. ${editing ? `${one ? "It goes" : "They go"} back to waiting when you save.` : `${one ? "It stays" : "They stay"} waiting in the queue.`} Undo brings ${one ? "it" : "them"} back.`,
    );
  };

  const arrange = () => change(tab, (l) => settle(tidy(l), models, bed));

  const choose = (next: Choices) => {
    const now = choices[tab]!;
    if (next.printerCode !== now.printerCode) {
      const other = PRINTER_BEDS[(options.find((p) => p.code === next.printerCode) ?? printer).bed];
      replace(tab, (l) => refit(l, models, other));
    }
    setChoices((all) => ({ ...all, [tab]: next }));
  };

  const onBuilder = useCallback(
    (partId: string) => new Set(Object.values(layouts).flatMap((l) => l.copies.filter((c) => c.partId === partId).map((c) => c.n))),
    [layouts],
  );

  const [adding, setAdding] = useState(false);
  const offers: Offer[] = [...known.values()]
    .filter((k) => k.tab === tab)
    .map((k) => {
      const taken = onBuilder(k.part.id);
      return { part: partOf(k.part.id)!, jobTitle: k.jobTitle, free: k.pool.filter((n) => !taken.has(n)) };
    });

  const add = (picks: Pick[]) => {
    if (!picks.length) return;
    setKnown((before) => {
      const next = new Map(before);
      for (const p of picks) {
        const had = next.get(p.part.id);
        next.set(p.part.id, had ? { ...had, pool: [...new Set([...had.pool, ...p.numbers])] } : { part: p.part, jobTitle: p.jobTitle, tab, pool: waitingNumbers(p.part) });
      }
      return next;
    });
    change(tab, (l) => settle(picks.reduce((acc, p) => addCopies(acc, p.part.id, p.numbers), l), models, bed));
    const count = picks.reduce((sum, p) => sum + p.numbers.length, 0);
    toast.note(`${plural(count, "copy", "copies")} added to the plate.`);
  };

  /* ----- keys: Delete, select all, undo ----- */

  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (e.defaultPrevented || adding || busyElsewhere(e.target)) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if ((e.key === "Delete" || e.key === "Backspace") && !mod && picked.size) remove([...picked]);
    else if (mod && key === "a") setSelected(new Set(layout.copies.map((c) => c.id)));
    else if (mod && key === "z" && !e.shiftKey) undo(tab);
    else if (mod && ((key === "z" && e.shiftKey) || key === "y")) redo(tab);
    else if (e.key === "Escape" && !tool && picked.size) setSelected(new Set());
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  /* ----- off to the slicer ----- */

  const label = (key: string) => {
    const t = tabs.find((x) => x.key === key)!;
    return `${t.material} · ${t.colourName}`;
  };
  const filled = tabs.filter((t) => layouts[t.key]!.copies.length > 0);
  const several = tabs.length > 1;
  const on = (key: string) => (several ? `${label(key)}: ` : "");

  const reason = ((): string | null => {
    for (const t of filled) {
      const bad = layouts[t.key]!.copies.find((c) => broken.has(c.partId));
      if (bad) return `${on(t.key)}Could not read ${known.get(bad.partId)?.part.modelName ?? "a model"}. Remove it from the plate.`;
    }
    if (filled.length === 0)
      return editing ? "A plate needs at least one object. To empty it, take it apart from its page." : "Every object is off the plates. Undo, or add parts.";
    for (const t of filled) {
      const l = layouts[t.key]!;
      if (l.copies.some((c) => !models[c.partId]) || checks[t.key]!.placed.length < l.copies.length) return "Loading the models.";
    }
    for (const t of filled) if (checks[t.key]!.advice) return `${on(t.key)}${checks[t.key]!.advice}`;
    for (const t of filled) if (!choices[t.key]!.filamentPreset) return `${on(t.key)}Pick a filament profile under More settings.`;
    return null;
  })();

  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);

  const inputOf = (key: string): NewPlateInput => {
    const t = tabs.find((x) => x.key === key)!;
    const l = layouts[key]!;
    const c = choices[key]!;
    const { placed: items } = checks[key]!;
    return {
      printerCode: c.printerCode,
      processPreset: c.processPreset,
      filamentPreset: c.filamentPreset,
      filament: t.material,
      colourName: t.colourName,
      bedType: c.bedType,
      settings: c.settings,
      notes: c.notes,
      parts: Object.keys(l.poses).map((partId) => ({
        partId,
        paint: l.poses[partId]!.paint,
        matrices: items.filter((p) => p.copy.partId === partId).map((p) => matrixOf(p.transform)),
      })),
    };
  };

  /** The plates list shows this drawing. The plate is made either way. */
  const keepPicture = (code: string, key: string) => {
    const t = tabs.find((x) => x.key === key)!;
    return drawPlate(
      printerOf(key).bed,
      checks[key]!.placed.map((p) => ({ model: p.model, colour: t.colourHex, matrix: matrixOf(p.transform) })),
    )
      .then((png) => savePlatePicture(code, png))
      .catch((e) => console.warn("Could not keep the plate's picture:", e));
  };

  async function slice() {
    if (reason || busy) return;
    setBusy(true);
    try {
      if (editing) {
        const plate = await update.mutateAsync({ code: editing.code, plate: inputOf(tab) });
        await keepPicture(plate.code, tab);
        cheerBuddy();
        toast.say(`${plate.code} is being sliced again.`);
        go(`/plates/sliced?plates=${plate.code}`);
        return;
      }
      const made = await create.mutateAsync({ plates: filled.map((t) => inputOf(t.key)) });
      await Promise.allSettled(
        filled.map((t, i) => {
          const plate = made.find((p) => p.filament === t.material && p.colourName === t.colourName) ?? made[i];
          return plate ? keepPicture(plate.code, t.key) : null;
        }),
      );
      cheerBuddy();
      toast.say(made.length === 1 ? `${made[0]!.code} is being sliced.` : `${made.length} plates are being sliced: ${made.map((p) => p.code).join(", ")}.`);
      go(`/plates/sliced?plates=${made.map((p) => p.code).join(",")}`);
    } catch (error) {
      setBusy(false);
      sadBuddy();
      if (error instanceof RequestError && error.status === 409) setConflict(error.message);
      else toast.oops(error);
    }
  }

  /* ----- the page ----- */

  const nameOf = (id: string) => {
    const copy = layout.copies.find((c) => c.id === id);
    const part = copy && partOf(copy.partId);
    return part ? `${part.modelName}, ${part.code} copy ${copy.n}` : "An object";
  };
  const rows: ObjectRow[] = layout.copies.flatMap((c) => {
    const part = partOf(c.partId);
    return part ? [{ id: c.id, name: part.modelName, partCode: part.code, n: c.n, thumb: thumbOf(part) }] : [];
  });
  const draw = useCallback(
    (thumb: Thumbable) => {
      const part = live.get(thumb.id) ?? known.get(thumb.id)?.part;
      if (part) drawMissingPart(part, () => void client.invalidateQueries({ queryKey: ["jobs"] }));
    },
    [live, known, client],
  );
  const notFit = misfits(trouble);
  const problems = new Map<string, string>([
    ...[...trouble].map(([id, t]): [string, string] => [id, TROUBLE_WORD[t]]),
    ...layout.copies.filter((c) => broken.has(c.partId)).map((c): [string, string] => [c.id, "Can't open"]),
  ]);
  const copies = filled.reduce((sum, t) => sum + layouts[t.key]!.copies.length, 0);

  const kicker = editing ? (
    <BackLink to={`/plates/${editing.code}`}>{editing.code}</BackLink>
  ) : (
    <BackLink to="/prints">All prints</BackLink>
  );

  return (
    <Page
      wide
      mono={Boolean(editing)}
      kicker={kicker}
      title={editing ? `Edit ${editing.code}` : several ? "New plates" : "New plate"}
      lead={
        editing
          ? "Move, add or remove objects. Saving slices the plate again."
          : several
            ? "One plate per filament, each on its own tab. Slicing makes them all at once."
            : "Drag objects to move them. Click one to turn it, lay it flat or paint supports."
      }
      actions={
        <Button kind="main" size="l" icon="plate" disabled={Boolean(reason)} busy={busy && "Sending to the slicer"} onClick={() => void slice()} title={reason ?? undefined}>
          {editing ? "Save and slice" : filled.length > 1 ? `Slice ${filled.length} plates` : "Slice"}
        </Button>
      }
    >
      <div className="mb-4 flex items-start gap-3 bg-link-wash p-3 text-[0.9rem] text-text sm:hidden">
        <PixelIcon name="info" size={18} className="mt-0.5 text-link" />
        <p>The plate builder works best on a bigger screen. You can look around here, but dragging is easier with a mouse.</p>
      </div>

      {start.skipped.length > 0 && (
        <p className="mb-4 flex items-start gap-2 text-[0.88rem] text-quiet">
          <PixelIcon name="info" size={18} className="mt-px flex-none" />
          <span>
            Left out, nothing of it is waiting: <span className="font-mono">{start.skipped.join(", ")}</span>
          </span>
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Tabs
          label="Plates, one per filament"
          value={tab}
          onChange={switchTab}
          items={tabs.map((t) => ({
            value: t.key,
            lead: <FilamentChip material={t.material} colourName={t.colourName} colourHex={t.colourHex} />,
            label: checks[t.key]!.trouble.size > 0 ? <PixelIcon name="warning" size={12} label="Needs attention" className="text-back" /> : null,
            count: layouts[t.key]!.copies.length,
          }))}
        />
        <p role="status" className={`flex items-center gap-2 text-[0.9rem] font-semibold ${reason ? (reason === "Loading the models." ? "text-quiet" : "text-back-deep") : "text-done-deep"}`}>
          <PixelIcon name={reason ? (reason === "Loading the models." ? "clock" : "warning") : "check"} size={18} />
          {reason ?? (filled.length > 1 ? `Ready: ${plural(copies, "object")} on ${filled.length} plates` : `Ready to slice: ${plural(copies, "object")}`)}
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
        <Card className="flex flex-col lg:sticky lg:top-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule px-3 py-2">
            <span className="text-[0.86rem] text-quiet">
              <span className="font-semibold text-text">{printer.name}</span> · <span className="font-mono">{bed.width} × {bed.depth} mm</span>
            </span>
            <span className="flex-1" />
            <IconButton size="s" icon="undo" label="Undo (Ctrl or ⌘ Z)" disabled={!canUndo(tab)} onClick={() => undo(tab)} className={QUIET_OFF} />
            <IconButton size="s" icon="undo" label="Redo (Shift Ctrl or ⌘ Z)" disabled={!canRedo(tab)} onClick={() => redo(tab)} className={`${QUIET_OFF} [&_svg]:-scale-x-100`} />
            <Button size="s" icon="grip" onClick={arrange} disabled={waitingHere || unreadable.length > 0 || layout.copies.length === 0}>
              Auto-arrange
            </Button>
          </div>
          <div className="relative h-[min(62dvh,100vw)] min-h-[20rem] bg-well lg:h-[calc(100dvh-19.5rem)] lg:min-h-[28rem]">
            {layout.copies.length === 0 ? (
              <div className="grid size-full place-items-center p-6">
                <EmptyState
                  art="queue-empty"
                  title="Nothing on this plate"
                  action={
                    <Button icon="plus" onClick={() => setAdding(true)}>
                      Add parts
                    </Button>
                  }
                >
                  {editing ? "Add parts, or undo to bring back what you removed." : "It is left out when you slice. Undo brings back what you removed."}
                </EmptyState>
              </div>
            ) : unreadable.length ? (
              <div className="grid size-full place-items-center p-6">
                <EmptyState
                  art="error"
                  title={`Could not read ${partOf(unreadable[0]!.partId)?.modelName ?? "a model"}`}
                  action={
                    <Button kind="danger" icon="trash" onClick={() => remove(unreadable.map((c) => c.id))}>
                      Remove {unreadable.length === 1 ? "it" : `its ${unreadable.length} copies`}
                    </Button>
                  }
                >
                  Its file would not open, so this plate can't be laid out. Remove it to carry on; {editing ? "its copies go back to waiting when you save." : "its copies stay waiting."}
                </EmptyState>
              </div>
            ) : waitingHere ? (
              <div className="grid size-full place-items-center">
                <EmptyState art="loading" title="Loading the models" />
              </div>
            ) : (
              <Stage
                key={tab}
                bed={bed}
                placed={placed}
                trouble={trouble}
                advice={advice}
                colour={here.colourHex}
                nameOf={nameOf}
                selected={picked}
                onPick={pick}
                tool={tool}
                onTool={setTool}
                onMove={(id, at: Vec2, nudged) => change(tab, (l) => moveTo(l, id, at), nudged ? `nudge ${id}` : undefined)}
                onTurn={(partId, rotation: Quat) => change(tab, (l) => turn(l, partId, rotation, models, bed))}
                onPaint={(partId, paint: SupportPaint) => {
                  change(tab, (l) => ({ ...l, poses: { ...l.poses, [partId]: { ...l.poses[partId]!, paint } } }));
                  // Paint does nothing while supports are off.
                  const c = choices[tab]!;
                  if (paint.enforce.length && c.settings.support === "off") setChoices((all) => ({ ...all, [tab]: { ...c, settings: { ...c.settings, support: "painted" } } }));
                }}
                onRemove={remove}
              />
            )}
          </div>
          <p className="hidden border-t border-rule px-3 py-2 text-[0.8rem] text-quiet lg:block">
            Drag an object to move it, or click it for more. Drag the empty bed to look around; scroll to zoom.
          </p>
        </Card>

        <div className="flex min-w-0 flex-col gap-5">
          <Card className="flex flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-rule px-4 py-2.5">
              <h2 className="text-[1rem] font-bold">
                Objects <span className="tnum ml-1 font-normal text-quiet">{layout.copies.length}</span>
              </h2>
              <Button size="s" icon="plus" onClick={() => setAdding(true)}>
                Add parts
              </Button>
            </div>
            {rows.length ? (
              <div className="max-h-[min(24rem,40dvh)] overflow-y-auto">
                <ObjectList rows={rows} selected={picked} problems={problems} onPick={pick} draw={draw} />
              </div>
            ) : (
              <p className="px-4 py-6 text-center text-[0.9rem] text-quiet">No objects on this plate.</p>
            )}
            <div className="flex flex-wrap gap-2 border-t border-rule bg-well px-3 py-2.5">
              <Button size="s" kind="danger" icon="trash" disabled={!picked.size} onClick={() => remove([...picked])}>
                {picked.size ? `Remove ${picked.size} selected` : "Remove selected"}
              </Button>
              {notFit.length > 0 && (
                <Button size="s" kind="danger" icon="x" onClick={() => remove(notFit)}>
                  {notFit.length === 1 ? "Remove the one that doesn't fit" : `Remove all ${notFit.length} that don't fit`}
                </Button>
              )}
            </div>
            <p className="border-t border-rule px-4 py-2 text-[0.78rem] leading-snug text-quiet">
              <Kbd>Shift</Kbd> or <Kbd>⌘</Kbd>-click picks more, <Kbd>⌘ A</Kbd> picks all, <Kbd>Delete</Kbd> removes. {editing ? "Removed copies go back to waiting when you save." : "Removed copies stay waiting."}
            </p>
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-[1rem] font-bold">{several ? `${label(tab)} plate` : "Print settings"}</h2>
            <Panel options={options} material={here.material} choices={choices[tab]!} onChoose={choose} />
          </Card>
        </div>
      </div>

      <Picker
        open={adding}
        onClose={() => setAdding(false)}
        material={here.material}
        colourName={here.colourName}
        colourHex={here.colourHex}
        known={offers}
        onBuilder={onBuilder}
        onAdd={add}
        thumbOf={thumbOf}
        draw={draw}
      />

      <Dialog
        open={conflict !== null}
        onClose={() => setConflict(null)}
        title="Someone got there first"
        footer={
          <>
            <Button kind="ghost" onClick={() => setConflict(null)}>
              Not now
            </Button>
            <Button icon="refresh" onClick={onReload}>
              Reload the parts
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-[0.94rem] text-quiet">
          <p>Some of these copies went onto another plate while you were working.</p>
          {conflict && <p className="bg-back-wash px-3 py-2 font-medium text-back-deep">{conflict}</p>}
          <p>Reload to start again from what is still waiting. What you arranged here will be lost.</p>
        </div>
      </Dialog>
    </Page>
  );
}

function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-quiet no-underline hover:text-text">
      <PixelIcon name="left" size={12} />
      {children}
    </Link>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="whitespace-nowrap bg-(--ui-key) px-1 font-mono text-[0.74rem] text-text">{children}</kbd>;
}
