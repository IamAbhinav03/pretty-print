import { serve } from "@hono/node-server";

import { app } from "@server/app";
import { onPrinterState, syncPrinterLinks } from "@server/bambu/monitor";
import { startTracker } from "@server/bambu/tracker";
import { migrateAndSeed } from "@server/db/migrate";
import { announce } from "@server/events";
import { resumeWeighing } from "@server/jobs";
import { resumeSlicing } from "@server/plates";


const port = Number(process.env.PORT ?? 3000);

await migrateAndSeed();
// The demo data, the first time the app starts on an empty database.
if (process.env.SEED_DEMO === "1") {
  await import("@server/seed")
    .then(({ seedIfEmpty }) => seedIfEmpty())
    .catch((error) => console.error("[seed] could not add the demo data:", error));
}

startTracker();
onPrinterState(() => announce("printers"));
await syncPrinterLinks().catch((error) => console.error("[printers] could not start links:", error));

const server = serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, () => console.log(`[app] listening on :${port}`));

// Pick up background work a restart interrupted.
void resumeSlicing()
  .then(resumeWeighing)
  .catch((error) => console.error("[app] could not resume background work:", error));

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    // Open event streams would hold the server up; do not wait for them.
    setTimeout(() => process.exit(0), 1500).unref();
  });
}
