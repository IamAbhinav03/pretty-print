import { useEffect, useState } from "react";

import { Page } from "@client/ui/shell";

import { Composer } from "./composer";
import { MyPrints } from "./my-prints";

/**
 * Print: send a new print on the left (the wider side, as it holds a 3D
 * view), follow your prints on the right. On phones the two stack, New print first.
 */
export default function PrintPage() {
  // The print just sent, marked in My prints for a little while.
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(null), 12_000);
    return () => clearTimeout(t);
  }, [fresh]);

  return (
    <Page title="Print" lead="Send your files to the makerspace printers, then follow them here." scene="print">
      <div className="grid items-start gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Composer onSent={(job) => setFresh(job.code)} />
        <MyPrints fresh={fresh} />
      </div>
    </Page>
  );
}
