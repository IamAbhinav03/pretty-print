import { useSyncPrinters } from "@client/lib/api";
import { Button } from "@client/ui/button";
import { useToast } from "@client/ui/toast";
import type { PrinterView } from "@shared/api";

type Size = "s" | "m";

/** Ask the printers for everything again now. Only printers the app can reach are asked. */
export function SyncButton({
  printers,
  label = "Sync",
  size = "s",
  quiet,
  className,
}: {
  printers: Pick<PrinterView, "code" | "name" | "configured" | "maintenance">[];
  label?: string;
  size?: Size;
  /** No toast when it worked: the page shows the news itself. */
  quiet?: boolean;
  className?: string;
}) {
  const sync = useSyncPrinters();
  const toast = useToast();
  const configured = printers.filter((p) => p.configured);
  if (configured.length === 0) return null;
  // A printer under maintenance is left alone: it may be off, or in pieces.
  const reachable = configured.filter((p) => !p.maintenance.on);
  const resting = reachable.length === 0;
  const one = reachable.length === 1 ? reachable[0]! : null;
  return (
    <Button
      size={size}
      icon="refresh"
      busy={sync.isPending && "Syncing"}
      disabled={resting}
      title={
        resting
          ? configured.length === 1
            ? `${configured[0]!.name} is under maintenance.`
            : "Every printer is under maintenance."
          : one
            ? `Ask the ${one.name} for its latest news`
            : `Ask every printer for its latest news${reachable.length < configured.length ? " (not the ones under maintenance)" : ""}`
      }
      className={className}
      onClick={(e) => {
        // On a card that opens the printer: sync, do not open it.
        e.preventDefault();
        e.stopPropagation();
        sync.mutate(
          reachable.map((p) => p.code),
          {
            onSuccess: (answers) => {
              if (quiet) return;
              const down = answers.filter((a) => a.connection !== "online").length;
              toast.say(
                down === 0
                  ? one
                    ? `${one.name} is up to date.`
                    : "Every printer is up to date."
                  : one
                    ? `${one.name} is not answering yet. It keeps trying.`
                    : `${down} of ${answers.length} printers are not answering yet. They keep trying.`,
              );
            },
            onError: (error) => toast.oops(error),
          },
        );
      }}
    >
      {label}
    </Button>
  );
}
