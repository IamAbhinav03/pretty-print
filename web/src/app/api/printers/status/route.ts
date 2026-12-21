import { printerStates, syncPrinterLinks } from "@/lib/bambu/monitor";
import { startTracker } from "@/lib/bambu/tracker";
import { getRole } from "@/lib/role";

let synced = false;

/** Live state of every connected printer, for the admin pages to poll. */
export async function GET() {
  if ((await getRole()) !== "admin") return Response.json({}, { status: 404 });
  if (!synced) {
    synced = true;
    startTracker();
    await syncPrinterLinks().catch((error) => console.error("[printers] sync failed:", error));
  }
  return Response.json(printerStates(), { headers: { "cache-control": "no-store" } });
}
