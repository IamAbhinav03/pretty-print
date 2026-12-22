/**
 * Sessions and sealed secrets against a real Postgres. Runs only with
 * TEST_DATABASE_URL set (a throwaway database, as for claims.db.test.ts):
 *
 *   TEST_DATABASE_URL=postgresql://t:t@localhost:55432/t npx vitest run security.db
 */
import crypto from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("sessions and sealed secrets (database)", () => {
  let m: {
    db: typeof import("@server/db")["db"];
    schema: typeof import("@server/db/schema");
    app: typeof import("@server/app")["app"];
    http: typeof import("@server/http");
    keyring: typeof import("@server/security/keyring");
    protect: typeof import("@server/security/protect");
  };
  let userId = "";
  const printerIds: string[] = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.APP_ENCRYPTION_KEY = crypto.randomBytes(32).toString("base64");
    process.env.NODE_ENV = "production";
    const { migrateAndSeed } = await import("@server/db/migrate");
    await migrateAndSeed();
    m = {
      db: (await import("@server/db")).db,
      schema: await import("@server/db/schema"),
      app: (await import("@server/app")).app,
      http: await import("@server/http"),
      keyring: await import("@server/security/keyring"),
      protect: await import("@server/security/protect"),
    };
    const [user] = await m.db.select().from(m.schema.users).limit(1);
    userId = user!.id;
  });

  afterAll(async () => {
    for (const id of printerIds) await m.db.delete(m.schema.printers).where(eq(m.schema.printers.id, id));
  });

  const cookieOf = (res: Response) => res.headers.get("set-cookie") ?? "";
  const signIn = (headers: Record<string, string> = {}) =>
    m.app.request("/api/session", { method: "POST", headers: { host: "localhost", "content-type": "application/json", ...headers }, body: JSON.stringify({ user: userId }) });

  it("signs in with a 24 hour, httpOnly, Lax cookie, and stores only the hash of its token", async () => {
    const res = await signIn();
    expect(res.status).toBe(201);
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=86400/);
    expect(cookie).not.toMatch(/Secure/i);
    const token = /pp_session=([^;]+)/.exec(cookie)![1]!;
    const rows = await m.db.select().from(m.schema.sessions).where(eq(m.schema.sessions.id, m.http.hashToken(token)));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).not.toBe(token);
    expect(await m.db.select().from(m.schema.sessions).where(eq(m.schema.sessions.id, token))).toHaveLength(0);
    const span = rows[0]!.expiresAt.getTime() - Date.now();
    expect(span).toBeGreaterThan(23.9 * 3_600_000);
    expect(span).toBeLessThanOrEqual(24 * 3_600_000);
    expect((await m.app.request("/api/me", { headers: { cookie: `pp_session=${token}` } })).status).toBe(200);
    // The stored hash is not a cookie value.
    expect((await m.app.request("/api/me", { headers: { cookie: `pp_session=${rows[0]!.id}` } })).status).toBe(401);
  });

  it("marks the cookie Secure behind a trusted proxy on HTTPS, or when forced", async () => {
    expect(cookieOf(await signIn({ "x-forwarded-proto": "https" }))).not.toMatch(/Secure/i);
    process.env.TRUST_PROXY = "1";
    try {
      expect(cookieOf(await signIn({ "x-forwarded-proto": "https" }))).toMatch(/Secure/i);
    } finally {
      delete process.env.TRUST_PROXY;
    }
    process.env.COOKIE_SECURE = "1";
    try {
      expect(cookieOf(await signIn())).toMatch(/Secure/i);
    } finally {
      delete process.env.COOKIE_SECURE;
    }
  });

  it("follows SESSION_HOURS", async () => {
    process.env.SESSION_HOURS = "2";
    try {
      expect(cookieOf(await signIn())).toMatch(/Max-Age=7200/);
    } finally {
      delete process.env.SESSION_HOURS;
    }
  });

  it("answers 401 with 'ran out' once the 24 hours are over, and prunes the row", async () => {
    const token = /pp_session=([^;]+)/.exec(cookieOf(await signIn()))![1]!;
    const headers = { cookie: `pp_session=${token}` };
    expect((await m.app.request("/api/me", { headers })).status).toBe(200);
    await m.db.update(m.schema.sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(m.schema.sessions.id, m.http.hashToken(token)));
    const res = await m.app.request("/api/me", { headers });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "Your sign-in ran out. Sign in again.", signIn: true, ranOut: true });
    await m.http.pruneSessions();
    expect(await m.db.select().from(m.schema.sessions).where(eq(m.schema.sessions.id, m.http.hashToken(token)))).toHaveLength(0);
  });

  it("seals printer secrets in the table, reads them plain in the server, and shows screens only flags", async () => {
    const { db, schema } = m;
    const [row] = await db
      .insert(schema.printers)
      .values({ code: `M-T${Date.now() % 100000}`, name: `Seal test ${Date.now()}`, model: "X", machinePreset: "x", defaultProcess: "x", accessCode: "ABCD1234", apiKey: "maker:hunter2", cameraUrl: "rtsp://u:pw123@10.0.0.9/live" })
      .returning();
    printerIds.push(row!.id);
    const raw = (await db.execute(sql`select access_code, api_key, camera_url from printers where id = ${row!.id}`)) as unknown as Array<Record<string, string>>;
    for (const value of Object.values(raw[0]!)) expect(value).toMatch(/^enc:v1:[0-9a-f]{8}:/);
    expect(JSON.stringify(raw)).not.toMatch(/ABCD1234|hunter2|pw123/);
    const [back] = await db.select().from(schema.printers).where(eq(schema.printers.id, row!.id));
    expect(back).toMatchObject({ accessCode: "ABCD1234", apiKey: "maker:hunter2", cameraUrl: "rtsp://u:pw123@10.0.0.9/live" });
  });

  it("moves plain text and old-key values onto the current key, and repeating it changes nothing", async () => {
    const { db, schema, protect, keyring } = m;
    const [row] = await db
      .insert(schema.printers)
      .values({ code: `M-U${Date.now() % 100000}`, name: `Plain test ${Date.now()}`, model: "X", machinePreset: "x", defaultProcess: "x" })
      .returning();
    printerIds.push(row!.id);
    const oldKey = crypto.randomBytes(32);
    const oldRing = keyring.buildKeyring({ APP_ENCRYPTION_KEY: oldKey.toString("base64") }, { production: true });
    await db.execute(sql`update printers set access_code = 'PLAIN123', api_key = ${keyring.seal("oldkeyed", oldRing)} where id = ${row!.id}`);
    const current = keyring.keyring();
    const oldRingForCurrent = { ...current, byId: new Map([...current.byId, [oldRing.current.id, oldKey]]) };
    keyring.useKeyring(oldRingForCurrent);
    try {
      const first = await protect.protectSecrets();
      expect(first.sealed).toBeGreaterThanOrEqual(1);
      expect(first.rewrapped).toBeGreaterThanOrEqual(1);
      const raw = (await db.execute(sql`select access_code, api_key from printers where id = ${row!.id}`)) as unknown as Array<Record<string, string>>;
      expect(keyring.sealedWith(raw[0]!.access_code!)).toBe(current.current.id);
      expect(keyring.sealedWith(raw[0]!.api_key!)).toBe(current.current.id);
      const second = await protect.protectSecrets();
      expect(second.sealed + second.rewrapped + second.unreadable).toBe(0);
      const [back] = await db.select().from(schema.printers).where(eq(schema.printers.id, row!.id));
      expect(back).toMatchObject({ accessCode: "PLAIN123", apiKey: "oldkeyed" });
    } finally {
      keyring.useKeyring(current);
    }
  });
});
