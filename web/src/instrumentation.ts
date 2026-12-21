/**
 * Runs once when a server instance starts, before it takes requests:
 * applies database migrations and seeds the test-mode users.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL) {
    console.warn("[db] DATABASE_URL not set — skipping migrations");
    return;
  }
  const { migrateAndSeed } = await import("./lib/db/migrate");
  await migrateAndSeed();
}
