import { usePrinters } from "@client/lib/api";
import { Link } from "react-router";

import { PixelIcon } from "@client/ui/pixel/icons";
import { Page } from "@client/ui/shell";

import { AddPrinter } from "./add-printer";
import { YourPrinters } from "./your-printers";

/** Admin settings. For now: which printers the makerspace has. */
export default function Settings() {
  const printers = usePrinters();
  return (
    <Page
      title="Printer settings"
      wide
      kicker={
        <Link to="/printers" className="inline-flex items-center gap-1.5 text-quiet no-underline hover:text-text">
          <PixelIcon name="back" size={12} />
          Printers
        </Link>
      }
    >
      <YourPrinters printers={printers.data} loading={printers.isPending} error={printers.error} onRetry={() => void printers.refetch()} />
      <AddPrinter printers={printers.data ?? []} />
    </Page>
  );
}
