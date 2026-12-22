import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { RequestError, useAddPrinter, useCatalogue } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { Switch } from "@client/ui/checkbox";
import { SearchField, TextField } from "@client/ui/fields";
import { Dialog } from "@client/ui/overlay";
import { EmptyState } from "@client/ui/scene";
import { Select } from "@client/ui/select";
import { Skeleton } from "@client/ui/surface";
import { Tabs } from "@client/ui/tabs";
import { useToast } from "@client/ui/toast";
import type { CatalogueModel, NewPrinterInput, PrinterView } from "@shared/api";
import { ART_BASES, ART_BASE_NAMES, nextAccent, type Accent, type ArtBase, type PrinterLook } from "@shared/printer-look";
import { PRINTER_NAME_MAX } from "@shared/printer-name";

import { ArtFloor, PrinterArt } from "../printers/art";
import { AccentPicker } from "./accent-picker";

const idle = (look: PrinterLook, accent: Accent) => ({ look, accent, doing: "idle" as const, on: true, percent: 0, thread: null, slots: [null, null, null, null] });
const mm = (b: { width: number; depth: number; height: number }) => `${b.width} × ${b.depth} × ${b.height} mm`;
const bedOf = (m: CatalogueModel) => (m.nozzles.find((n) => n.nozzle === "0.4") ?? m.nozzles[0])?.bed;

/** Pick a model from the slicer's list, then name it and give it a colour. */
export function AddPrinter({ printers }: { printers: PrinterView[] }) {
  const catalogue = useCatalogue();
  const [brand, setBrand] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<CatalogueModel | null>(null);
  const accent = nextAccent(printers.map((p) => p.accent));

  const brands = useMemo(() => [...new Set((catalogue.data ?? []).map((m) => m.brand))], [catalogue.data]);
  const current = brand && brands.includes(brand) ? brand : (brands[0] ?? "");
  const q = search.trim().toLowerCase();
  const models = (catalogue.data ?? []).filter((m) => m.brand === current && (!q || m.model.toLowerCase().includes(q)));

  return (
    <section aria-labelledby="add-printer">
      <h3 id="add-printer" className="m-0 mb-4 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">
        Add a printer
      </h3>
      {catalogue.isPending ? (
        <Skeleton className="h-[260px]" />
      ) : catalogue.error ? (
        <EmptyState art="error" title="Could not get the printer list" action={<Button icon="refresh" onClick={() => void catalogue.refetch()}>Try again</Button>}>
          {catalogue.error.message}
        </EmptyState>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Tabs label="Brand" value={current} onChange={setBrand} items={brands.map((b) => ({ value: b, label: b }))} />
            <SearchField value={search} onChange={setSearch} placeholder="Search models" label="Search models" className="w-full sm:w-64" />
          </div>
          <p className="mb-5 mt-0 text-[0.9rem] text-quiet">Bambu Lab printers slice with Bambu Studio. The others slice with OrcaSlicer.</p>
          {models.length === 0 ? (
            <EmptyState art="no-results" title="No models match" size="s">
              Try another name, or another brand.
            </EmptyState>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {models.map((m) => (
                <li key={`${m.engine}-${m.model}`} className="min-w-0">
                  <Tile model={m} accent={accent} onPick={() => setPicked(m)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {picked && <AddDialog key={picked.model} model={picked} accent={accent} onClose={() => setPicked(null)} />}
    </section>
  );
}

function Tile({ model, accent, onPick }: { model: CatalogueModel; accent: Accent; onPick: () => void }) {
  const bed = bedOf(model);
  return (
    <button type="button" onClick={onPick} className="px px-card px-card-hover flex h-full w-full cursor-pointer flex-col overflow-hidden text-left outline-none focus-visible:[--px-b:2px] focus-visible:[--px-c:var(--color-link)]">
      <span className="ground relative flex h-[120px] w-full items-end justify-center overflow-hidden">
        <ArtFloor className="absolute inset-x-0 bottom-0 h-[12px] w-full" />
        <PrinterArt {...idle(model.look, accent)} className="relative mb-[10px] !h-[104px] !w-[134px] lg:!h-[104px] lg:!w-[134px]" />
      </span>
      <span className="flex flex-col gap-0.5 border-t border-rule p-3">
        <span className="text-[0.94rem] font-bold leading-tight">{model.model}</span>
        {bed && <span className="font-mono text-[0.8rem] text-quiet">{mm(bed)}</span>}
      </span>
    </button>
  );
}

const SIDE = [
  { value: "0", label: "No side spools" },
  { value: "1", label: "One side spool" },
  { value: "4", label: "Four side spools" },
] as const;

function AddDialog({ model, accent: suggested, onClose }: { model: CatalogueModel; accent: Accent; onClose: () => void }) {
  const add = useAddPrinter();
  const toast = useToast();
  const navigate = useNavigate();
  const custom = model.brand === "Custom";
  const [name, setName] = useState(model.model);
  const [nozzle, setNozzle] = useState((model.nozzles.find((n) => n.nozzle === "0.4") ?? model.nozzles[0]!).nozzle);
  const [accent, setAccent] = useState<Accent>(suggested);
  const [look, setLook] = useState<PrinterLook>(model.look);
  const first = bedOf(model);
  const [dims, setDims] = useState({ width: String(first?.width ?? 250), depth: String(first?.depth ?? 250), height: String(first?.height ?? 250) });
  const fields = add.error instanceof RequestError ? add.error.fields : {};

  const size = (k: keyof typeof dims) => Math.max(50, Math.min(1000, Math.round(Number(dims[k])) || 0));
  const bad = custom && (["width", "depth", "height"] as const).some((k) => !(Number(dims[k]) >= 50 && Number(dims[k]) <= 1000));
  const entry = model.nozzles.find((n) => n.nozzle === nozzle)!;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (bad) return;
    const input: NewPrinterInput = {
      machine: entry.machine,
      engine: model.engine,
      name: name.trim() || undefined,
      accent,
      ...(custom ? { look, bed: { width: size("width"), depth: size("depth"), height: size("height") } } : {}),
    };
    add.mutate(input, {
      onSuccess: (saved) => {
        toast.say(`${saved.name} added. Set up its connection on its page.`);
        onClose();
        void navigate(`/printers/${saved.code}`);
      },
      onError: (e) => toast.oops(e),
    });
  }

  const form = "add-printer-form";
  return (
    <Dialog
      open
      wide={custom}
      onClose={onClose}
      title={`Add ${model.model}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="main" type="submit" form={form} icon="plus" disabled={bad} busy={add.isPending && "Adding"}>
            Add
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="ground relative flex h-[170px] items-end justify-center overflow-hidden">
          <ArtFloor className="absolute inset-x-0 bottom-0 h-[16px] w-full" />
          <PrinterArt {...idle(custom ? look : model.look, accent)} bed={custom ? { width: size("width"), depth: size("depth"), height: size("height") } : first} className="relative mb-[14px] !h-[150px] !w-[194px] lg:!h-[150px] lg:!w-[194px]" />
        </div>
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={PRINTER_NAME_MAX} error={fields.name} hint="If the name is taken, a number is added." autoComplete="off" />
        <Select label="Nozzle" value={nozzle} onChange={setNozzle} options={model.nozzles.map((n) => ({ value: n.nozzle, label: `${n.nozzle} mm` }))} />
        <div className="flex flex-col gap-1.5">
          <span className="text-[0.88rem] font-semibold">Colour</span>
          <AccentPicker value={accent} onChange={setAccent} label="Colour" />
        </div>
        {custom && (
          <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            <Select label="Drawing" value={look.base} onChange={(base) => setLook({ ...look, base: base as ArtBase })} options={ART_BASES.map((b) => ({ value: b, label: ART_BASE_NAMES[b] }))} />
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <Switch on={look.extruders === 2} onChange={(on) => setLook({ ...look, extruders: on ? 2 : 1 })} label="Dual extruder" />
              <Switch on={look.ams} onChange={(ams) => setLook({ ...look, ams })} label="AMS on top" />
            </div>
            <Select label="Spools on the sides" value={String(look.spools)} onChange={(v) => setLook({ ...look, spools: Number(v) as PrinterLook["spools"] })} options={SIDE.map((o) => ({ ...o }))} />
            <div className="grid grid-cols-3 gap-3">
              {(["width", "depth", "height"] as const).map((k) => (
                <TextField
                  key={k}
                  label={`Bed ${k} (mm)`}
                  inputMode="numeric"
                  value={dims[k]}
                  onChange={(e) => setDims({ ...dims, [k]: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                  error={dims[k] !== "" && !(Number(dims[k]) >= 50 && Number(dims[k]) <= 1000) ? "50 to 1000" : undefined}
                  className="[&_input]:font-mono"
                />
              ))}
            </div>
          </fieldset>
        )}
      </form>
    </Dialog>
  );
}
