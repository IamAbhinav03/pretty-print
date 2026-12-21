import "server-only";

import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;

/**
 * One pool per server process, opened on first use — not at import, because
 * the build imports every route to collect page data and has no database.
 * In development the module is re-evaluated on every edit, so the pool is
 * parked on globalThis instead of leaking a new one each time.
 */
const globalForDb = globalThis as unknown as { __ppDb?: Db; __ppSql?: postgres.Sql };

function getDb(): Db {
  if (globalForDb.__ppDb) return globalForDb.__ppDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  globalForDb.__ppSql ??= postgres(url, { max: 10 });
  globalForDb.__ppDb = drizzle(globalForDb.__ppSql, { schema });
  return globalForDb.__ppDb;
}

export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export { schema };
