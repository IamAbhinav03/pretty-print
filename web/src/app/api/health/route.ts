import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { slicerHealth } from "@/lib/slicer";

/** Liveness for the whole stack: the app, its database, and the slicer. */
export async function GET() {
  const [database, slicer] = await Promise.allSettled([
    db.execute(sql`select 1`),
    slicerHealth(),
  ]);
  const body = {
    app: "ok",
    database: database.status === "fulfilled" ? "ok" : "down",
    slicer: slicer.status === "fulfilled" ? slicer.value : { ok: false },
  };
  const healthy = body.database === "ok";
  return Response.json(body, { status: healthy ? 200 : 503 });
}
