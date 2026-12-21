import path from "node:path";

import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";

import { db } from "./index";
import { printers, users } from "./schema";

/** The two test-mode people the role tag switches between. */
const SEED_USERS = [
  { name: "Demo Member", role: "user" as const },
  { name: "Print Admin", role: "admin" as const },
];

/** The makerspace's two printers; connection details are added on the Printers page. */
const SEED_PRINTERS = [
  { name: "H2C", model: "Bambu Lab H2C", machinePreset: "Bambu Lab H2C 0.4 nozzle", defaultProcess: "0.20mm Standard @BBL H2C" },
  { name: "P2S", model: "Bambu Lab P2S", machinePreset: "Bambu Lab P2S 0.4 nozzle", defaultProcess: "0.20mm Standard @BBL P2S" },
];

/**
 * Bring the database up to date and make sure the test-mode users exist.
 * Called once per server start from instrumentation.ts. Postgres may still be
 * starting when the app does, so the first connection is retried.
 */
export async function migrateAndSeed() {
  const folder = path.join(process.cwd(), "drizzle");
  for (let attempt = 1; ; attempt++) {
    try {
      await migrate(db, { migrationsFolder: folder });
      break;
    } catch (error) {
      if (attempt >= 20) throw error;
      console.warn(`[db] migrate attempt ${attempt} failed, retrying:`, (error as Error).message);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  for (const person of SEED_USERS) {
    const existing = await db.select().from(users).where(eq(users.role, person.role)).limit(1);
    if (existing.length === 0) await db.insert(users).values(person);
  }
  const existingPrinters = await db.select({ id: printers.id }).from(printers).limit(1);
  if (existingPrinters.length === 0) await db.insert(printers).values(SEED_PRINTERS);
  console.log("[db] migrations applied, test users and printers present");
}
