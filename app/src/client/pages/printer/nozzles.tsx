import { useCatalogue, useMe, useUpdatePrinter } from "@client/lib/api";
import { Checkbox } from "@client/ui/checkbox";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";
import { sameSize } from "@shared/nozzle-sizes";
import { mm } from "@shared/nozzles";

const Heading = ({ children }: { children: string }) => <h3 className="m-0 text-[0.78rem] font-semibold uppercase tracking-[0.06em] text-faint">{children}</h3>;

/**
 * The nozzle sizes on hand. A printer that says its own (a Bambu, a U1) just shows what it said; one that
 * cannot (a Prusa, a plain Klipper) gets a tick box per size its model has a profile for, saved at once.
 * Plates on it then pick one of the ticked sizes.
 */
export function NozzleSection({ printer }: { printer: PrinterView }) {
  const me = useMe();
  const catalogue = useCatalogue();
  const update = useUpdatePrinter();
  const toast = useToast();
  if (me.data?.role !== "admin") return null;

  if (printer.reportsNozzle) {
    return (
      <section aria-label="Nozzles" className="flex flex-col gap-2 border-t border-rule pt-4">
        <Heading>Nozzles</Heading>
        <p className="m-0 text-[0.9rem] text-quiet">
          <span className="font-mono text-text">{mm(printer.nozzle)}</span>, as the {printer.name} reports it. It changes by itself when the nozzle is swapped.
        </p>
      </section>
    );
  }

  const model = catalogue.data?.find((m) => m.engine === printer.engine && m.model === printer.model);
  const offered = (model?.nozzles ?? []).map((n) => n.nozzle).sort((a, b) => Number(a) - Number(b));
  const sizes = printer.nozzles;
  const save = (next: string[]) =>
    update.mutate(
      { code: printer.code, nozzles: next },
      {
        onSuccess: (after) => toast.say(after.nozzle !== printer.nozzle ? `Nozzles saved. The ${printer.name} now starts on ${mm(after.nozzle)}.` : "Nozzles saved."),
        onError: (error) => toast.oops(error),
      },
    );

  return (
    <section aria-label="Nozzles" className="flex flex-col gap-2.5 border-t border-rule pt-4">
      <Heading>Nozzles</Heading>
      {catalogue.isPending ? (
        <p className="m-0 text-[0.9rem] text-quiet">Loading the sizes…</p>
      ) : offered.length <= 1 ? (
        <p className="m-0 text-[0.9rem] text-quiet">
          <span className="font-mono text-text">{mm(printer.nozzle)}</span>. The slicer has no other nozzle size for the {printer.model}.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {offered.map((size) => {
              const on = sizes.some((s) => sameSize(s, size));
              return (
                <Checkbox
                  key={size}
                  label={mm(size)}
                  showLabel
                  checked={on}
                  // At least one stays ticked.
                  disabled={update.isPending || (on && sizes.length === 1)}
                  onChange={(next) => save(next ? [...sizes, size] : sizes.filter((s) => !sameSize(s, size)))}
                />
              );
            })}
          </div>
          <p className="m-0 text-[0.84rem] leading-snug text-quiet">
            The {printer.name} can't say which nozzle is on it, so tick the sizes you have for it. Plates pick one; <span className="font-mono">{mm(printer.nozzle)}</span> is the default.
          </p>
        </>
      )}
    </section>
  );
}
