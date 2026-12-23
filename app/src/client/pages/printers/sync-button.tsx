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
  printers: Pick<PrinterView, "code" | "name" | "configured">[];
  label?: string;
  size?: Size;
  /** No toast when it worked: the page shows the news itself. */
  quiet?: boolean;
  className?: string;
}) {
  const sync = useSyncPrinters();
  const toast = useToast();
  const reachable = printers.filter((p) => p.configured);
  if (reachable.length === 0) return null;
  const one = reachable.length === 1 ? reachable[0]! : null;
  return (
    <Button
      size={size}
      icon="refresh"
      busy={sync.isPending && "Syncing"}
      title={one ? `Ask the ${one.name} for its latest news` : "Ask every printer for its latest news"}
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
