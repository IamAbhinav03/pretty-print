import path from "node:path";

import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";

import { withCode } from "../ids";
import { db } from "./index";
import { jobs, users } from "./schema";

/**
 * Accounts that are always there, whatever happens to the demo data: one
 * admin and one member to sign in as. The demo seed adds many more.
 */
const BASE_USERS = [
  { name: "Makerspace Admin", email: "admin@makerspace.local", role: "admin" as const },
  { name: "Guest Member", email: "guest@makerspace.local", role: "member" as const },
];

/**
 * Bring the database up to date and make sure the base accounts exist.
 * Printers are added by admins from the catalogue; a new install has none. Called once per server start from main.ts. Postgres may
 * still be starting when the app does, so the first connection is retried.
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
  // Sent back is rejected now. Not in a migration: they all run in one transaction, where a fresh database cannot use "rejected" yet.
  await db.update(jobs).set({ state: "rejected" }).where(eq(jobs.state, "sent_back"));
  for (const person of BASE_USERS) {
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, person.email)).limit(1);
    if (!existing) await withCode("user", (code) => db.insert(users).values({ ...person, code }));
  }
  console.log("[db] migrations applied, base accounts present");
}
