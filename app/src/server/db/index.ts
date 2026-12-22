import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

export const db = drizzle(postgres(url, { max: 10, onnotice: () => {} }), { schema });

/** The database handle, or a transaction on it. */
export type Db = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
