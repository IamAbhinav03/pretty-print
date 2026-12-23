import { useSyncPrinters, useUpdatePrinter } from "@client/lib/api";
import { useContextMenu, type MenuEntry } from "@client/ui/context-menu";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";

/** Put a printer under maintenance or back in service, with the words to say so. */
export function useMaintenance() {
  const update = useUpdatePrinter();
  const toast = useToast();
  return {
    pending: update.isPending,
    set(printer: Pick<PrinterView, "code" | "name">, on: boolean, note?: string, then?: () => void) {
      update.mutate(
        { code: printer.code, maintenance: on ? { on, note: note?.trim() || undefined } : { on } },
        {
          onSuccess: () => {
            toast.say(on ? `${printer.name} is under maintenance. It can't be sent prints.` : `${printer.name} is back in service.`);
            then?.();
          },
          onError: (error) => toast.oops(error),
        },
      );
    },
  };
}

/** The right-click menu of a printer, on its card and on its page. */
export function usePrinterMenu(printer: PrinterView, opts: { page?: boolean; onSetUp: () => void }) {
  const maintenance = useMaintenance();
  const sync = useSyncPrinters();
  const toast = useToast();
  return useContextMenu(
    (): MenuEntry[] => [
      !opts.page && { kind: "link", label: `Open ${printer.name}`, icon: "printer", to: `/printers/${printer.code}` },
      printer.job && { kind: "link", label: `Open ${printer.job.code}, ${printer.job.ended ? "the last plate" : "printing now"}`, icon: "plate", to: `/plates/${printer.job.code}` },
      printer.configured && {
        label: "Sync now",
        icon: "refresh",
        disabled: printer.maintenance.on && `${printer.name} is under maintenance.`,
        onSelect: () => sync.mutate([printer.code], { onSuccess: () => toast.say(`Asked the ${printer.name} for its latest news.`), onError: (error) => toast.oops(error) }),
      },
      {
        label: printer.maintenance.on ? "Back in service" : "Mark under maintenance",
        icon: printer.maintenance.on ? "check" : "warning",
        onSelect: () => maintenance.set(printer, !printer.maintenance.on),
      },
      { label: printer.configured ? "Change LAN details" : "Set up", icon: printer.configured ? "pencil" : "plus", onSelect: opts.onSetUp },
      { kind: "separator" },
      { kind: "copy", label: `Copy ${printer.code}`, icon: "copy", text: printer.code },
    ],
    { label: printer.name },
  );
}
