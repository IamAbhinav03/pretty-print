/**
 * Runs once when a server instance starts, before it takes requests:
 * applies database migrations, seeds the test-mode users and printers, and
 * opens the LAN links to the printers.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL) {
    console.warn("[db] DATABASE_URL not set — skipping migrations");
    return;
  }
  const { migrateAndSeed } = await import("./lib/db/migrate");
  await migrateAndSeed();
  // Connect to every printer with LAN details, so their state is live from the start.
  const { syncPrinterLinks } = await import("./lib/bambu/monitor");
  const { startTracker } = await import("./lib/bambu/tracker");
  startTracker();
  await syncPrinterLinks().catch((error) => console.error("[printers] could not start links:", error));
}
