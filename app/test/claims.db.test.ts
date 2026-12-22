/**
 * Claiming copies against a real Postgres: the row lock has to stop two
 * admins planning the same copy. Runs only with TEST_DATABASE_URL set, and
 * cleans up after itself, but point it at a throwaway database all the same:
 *
 *   TEST_DATABASE_URL=postgresql://t:t@localhost:55432/t npx vitest run claims
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS } from "@shared/print-settings";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("claiming copies (database)", () => {
  // Loaded after DATABASE_URL is set: the client reads it on import.
  let m: {
    db: typeof import("@server/db")["db"];
    schema: typeof import("@server/db/schema");
    plates: typeof import("@server/plates");
    ids: typeof import("@server/ids");
    HttpError: typeof import("@server/http")["HttpError"];
  };
  const made = { users: [] as string[], jobs: [] as string[], plates: [] as string[] };
  let partId = "";
  let printerId = "";
  let userId = "";

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    const { migrateAndSeed } = await import("@server/db/migrate");
    await migrateAndSeed();
    m = {
      db: (await import("@server/db")).db,
      schema: await import("@server/db/schema"),
      plates: await import("@server/plates"),
      ids: await import("@server/ids"),
      HttpError: (await import("@server/http")).HttpError,
    };
    const { db, schema, ids } = m;
    const [printer] = await db.select().from(schema.printers).limit(1);
    printerId = printer!.id;
    const [user] = await db
      .insert(schema.users)
      .values({ code: ids.makeCode("user"), name: "Claim Test", email: `claim-${ids.uuidv7()}@test.invalid`, role: "admin", demo: true })
      .returning();
    userId = user!.id;
    made.users.push(userId);
    const [job] = await db.insert(schema.jobs).values({ code: ids.makeCode("job"), ownerId: userId, title: "Claim test", demo: true }).returning();
    made.jobs.push(job!.id);
    const [part] = await db
      .insert(schema.jobParts)
      .values({
        jobId: job!.id,
        n: 1,
        modelPath: `models/${ids.uuidv7()}.stl`,
        modelName: "claim.stl",
        modelBytes: 84,
        modelFormat: "stl",
        quantity: 2,
        material: "PLA",
        colourName: "White",
        colourHex: "#ffffff",
      })
      .returning();
    partId = part!.id;
  });

  afterAll(async () => {
    if (!m) return;
    const { db, schema } = m;
    const { inArray } = await import("drizzle-orm");
    if (made.plates.length) await db.delete(schema.plates).where(inArray(schema.plates.id, made.plates));
    if (made.jobs.length) await db.delete(schema.jobs).where(inArray(schema.jobs.id, made.jobs));
    if (made.users.length) await db.delete(schema.users).where(inArray(schema.users.id, made.users));
  });

  /** Claim `copies` of the part and put them on a new ready plate, in one transaction. */
  const plan = (copies: number, hold?: Promise<void>) =>
    m.plates.inTransaction(async (tx) => {
      await m.plates.claimCopies(tx, new Map([[partId, copies]]));
      await hold;
      const [plate] = await tx
        .insert(m.schema.plates)
        .values({
          code: m.ids.makeCode("plate"),
          printerId,
          createdBy: userId,
          status: "ready",
          processPreset: "test",
          filamentPreset: "test",
          material: "PLA",
          colourName: "White",
          colourHex: "#ffffff",
          bedType: "Textured PEI Plate",
          settings: DEFAULT_SETTINGS,
          demo: true,
        })
        .returning();
      made.plates.push(plate!.id);
      await tx.insert(m.schema.plateObjects).values(
        Array.from({ length: copies }, (_, i) => ({ plateId: plate!.id, partId, n: i + 1, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] })),
      );
      return plate!.id;
    });

  const conflict = (error: unknown) => error instanceof m.HttpError && error.status === 409;

  it("refuses more copies than the part has", async () => {
    await expect(plan(3)).rejects.toSatisfy(conflict);
  });

  it("lets one of two admins have the last free copy", async () => {
    await plan(1); // one of two copies is now on a plate
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    // The first holds the part's row while it works; the second has to wait for it.
    const first = plan(1, held);
    await new Promise((r) => setTimeout(r, 100));
    const second = plan(1);
    await new Promise((r) => setTimeout(r, 100));
    release();
    const results = await Promise.allSettled([first, second]);
    expect(results[0]!.status).toBe("fulfilled");
    expect(results[1]!.status).toBe("rejected");
    expect(conflict((results[1] as PromiseRejectedResult).reason)).toBe(true);
  });

  it("frees copies when their plate fails", async () => {
    const { db, schema } = m;
    const { eq } = await import("drizzle-orm");
    // Both copies are on plates now; fail one plate and its copy is free again.
    await expect(plan(1)).rejects.toSatisfy(conflict);
    await db.update(schema.plates).set({ status: "failed" }).where(eq(schema.plates.id, made.plates[0]!));
    await expect(plan(1)).resolves.toBeTypeOf("string");
  });

  it("treats copies printed by hand as taken", async () => {
    const { db, schema } = m;
    const { eq } = await import("drizzle-orm");
    // Two copies, one plate has failed (so both are free): one printed by hand leaves one.
    await db.update(schema.plates).set({ status: "failed" }).where(eq(schema.plates.status, "ready"));
    await db.update(schema.jobParts).set({ printedByHand: 1 }).where(eq(schema.jobParts.id, partId));
    await expect(plan(2)).rejects.toSatisfy(conflict);
    await expect(plan(1)).resolves.toBeTypeOf("string");
    await db.update(schema.jobParts).set({ printedByHand: 0 }).where(eq(schema.jobParts.id, partId));
  });
});
