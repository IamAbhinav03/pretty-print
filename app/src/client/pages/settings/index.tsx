import { usePrinters } from "@client/lib/api";
import { Page } from "@client/ui/shell";

import { AddPrinter } from "./add-printer";
import { YourPrinters } from "./your-printers";

/** Admin settings. For now: which printers the makerspace has. */
export default function Settings() {
  const printers = usePrinters();
  return (
    <Page title="Settings" wide>
      <h2 className="m-0 mb-5 font-hand text-[1.6rem]">Printers</h2>
      <YourPrinters printers={printers.data} loading={printers.isPending} error={printers.error} onRetry={() => void printers.refetch()} />
      <AddPrinter printers={printers.data ?? []} />
    </Page>
  );
}
