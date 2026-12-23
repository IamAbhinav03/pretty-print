/*
 * Which sign-in an install gets, and the Zitadel sign-in up to the point
 * where it would touch the database. Zitadel itself is a fake fetch.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { AuthConfigError, zitadelConfig } from "@server/auth/config";
import { Zitadel, ZitadelDown } from "@server/auth/zitadel";

const FULL = { ZITADEL_URL: "http://zitadel:8080/", ZITADEL_TOKEN: "pat", ZITADEL_PROJECT_ID: "123", APP_URL: "https://print.example" };

describe("the settings decide the sign-in", () => {
  it("is the test list with no Zitadel settings, even with APP_URL", () => {
    expect(zitadelConfig({})).toBeNull();
    expect(zitadelConfig({ APP_URL: "https://print.example" })).toBeNull();
  });

  it("is Zitadel with every setting", () => {
    expect(zitadelConfig(FULL)).toMatchObject({ url: "http://zitadel:8080", token: "pat", projectId: "123", appUrl: "https://print.example", instanceHost: null });
  });

  it("refuses to start when half set up, naming what is missing", () => {
    expect(() => zitadelConfig({ ZITADEL_URL: "http://zitadel:8080" })).toThrow(AuthConfigError);
    expect(() => zitadelConfig({ ...FULL, APP_URL: "" })).toThrow(/APP_URL is missing/);
    expect(() => zitadelConfig({ ...FULL, ZITADEL_TOKEN: "", ZITADEL_TOKEN_FILE: "/no/such/file" })).toThrow(/cannot be read/);
    expect(() => zitadelConfig({ ...FULL, ZITADEL_URL: "zitadel" })).toThrow(/not an address/);
  });
});

type Call = { method: string; path: string; body: unknown; headers: Record<string, string> };

/** A fake Zitadel: answers by "METHOD /path", records what it was sent. */
function fakeZitadel(answers: Record<string, (body: any) => [number, unknown]>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init.method!, path, body, headers: init.headers as Record<string, string> });
    const answer = answers[`${init.method} ${path}`];
    if (!answer) return new Response(JSON.stringify({ code: 5, message: "not found" }), { status: 404 });
    const [status, data] = answer(body);
    return new Response(JSON.stringify(data), { status });
  }) as typeof fetch;
  return { calls, fetcher };
}

describe("the Zitadel client", () => {
  const config = { ...zitadelConfig(FULL)!, instanceHost: "localhost:8080" };

  it("sends the token and the instance host, and carries Zitadel's error id", async () => {
    const { calls, fetcher } = fakeZitadel({
      "POST /v2/sessions": () => [400, { code: 3, message: "Password is invalid", details: [{ id: "COMMAND-3M0fs", message: "Errors.User.Password.Invalid" }] }],
    });
    const z = new Zitadel(config, fetcher);
    const error = await z.checkPassword("u1", "nope").catch((e) => e);
    expect(error.status).toBe(400);
    expect(error.id).toContain("Errors.User.Password.Invalid");
    expect(calls[0]!.headers).toMatchObject({ authorization: "Bearer pat", "x-zitadel-instance-host": "localhost:8080" });
    expect(calls[0]!.body).toEqual({ checks: { user: { userId: "u1" }, password: { password: "nope" } } });
  });

  it("says when Zitadel is not there at all", async () => {
    const z = new Zitadel(config, (async () => {
      throw new Error("ECONNREFUSED");
    }) as typeof fetch);
    await expect(z.checkSetup()).rejects.toBeInstanceOf(ZitadelDown);
  });

  it("explains a refused token at start", async () => {
    const z = new Zitadel(config, fakeZitadel({ "GET /management/v1/projects/123": () => [401, { message: "Unauthenticated" }] }).fetcher);
    await expect(z.checkSetup()).rejects.toThrow(/refused ZITADEL_TOKEN/);
  });

  it("finds one person by email, and nobody when two answer", async () => {
    const one = { userId: "u1", state: "USER_STATE_ACTIVE", human: { profile: { displayName: "Ada L" }, email: { email: "Ada@Example.org" } } };
    const z1 = new Zitadel(config, fakeZitadel({ "POST /v2/users": () => [200, { result: [one] }] }).fetcher);
    expect(await z1.findByEmail("ada@example.org")).toEqual({ id: "u1", email: "ada@example.org", name: "Ada L", active: true });
    const z2 = new Zitadel(config, fakeZitadel({ "POST /v2/users": () => [200, { result: [one, { ...one, userId: "u2" }] }] }).fetcher);
    expect(await z2.findByEmail("ada@example.org")).toBeNull();
  });

  it("reads Google's answer, with the userinfo at the top or under User", async () => {
    const userinfo = { email: "Ada@Example.org", email_verified: true, given_name: "Ada", family_name: "Lovelace" };
    for (const raw of [userinfo, { User: userinfo }]) {
      const { calls, fetcher } = fakeZitadel({ "POST /v2/idp_intents/i1": () => [200, { idpInformation: { userId: "g-1", userName: "ada@example.org", rawInformation: raw } }] });
      expect(await new Zitadel(config, fetcher).idpIntent("i1", "tok")).toEqual({
        userId: null,
        idpUserId: "g-1",
        idpUserName: "ada@example.org",
        email: "ada@example.org",
        emailVerified: true,
        givenName: "Ada",
        familyName: "Lovelace",
      });
      expect(calls[0]!.body).toEqual({ idpIntentToken: "tok" });
    }
  });

  it("signs in with the provider's word, and reads it back", async () => {
    const { calls, fetcher } = fakeZitadel({
      "POST /v2/sessions": () => [201, { sessionId: "s1", sessionToken: "t1" }],
      "GET /v2/sessions/s1": () => [200, { session: { factors: { user: { id: "u1" }, intent: { verifiedAt: "2026-12-23T00:00:00Z" } } } }],
    });
    const z = new Zitadel(config, fetcher);
    await z.checkIdpIntent("u1", "i1", "tok");
    expect(calls[0]!.body).toEqual({ checks: { user: { userId: "u1" }, idpIntent: { idpIntentId: "i1", idpIntentToken: "tok" } } });
    expect(await z.factors("s1")).toMatchObject({ userId: "u1", idp: true, password: false });
  });

  it("points reset links at this site, never at a request's Host", async () => {
    const { calls, fetcher } = fakeZitadel({ "POST /v2/users/u1/password_reset": () => [200, {}] });
    await new Zitadel(config, fetcher).sendPasswordReset("u1");
    expect((calls[0]!.body as any).sendLink.urlTemplate).toBe("https://print.example/reset-password?user={{.UserID}}&code={{.Code}}");
  });
});

describe("an install with Zitadel set up", () => {
  let app: typeof import("@server/app")["app"];
  let mode: string;
  const saved = { ...process.env };
  const person = { userId: "u1", state: "USER_STATE_ACTIVE", human: { profile: { displayName: "Ada" }, email: { email: "ada@example.org" } } };
  let methods: string[] = [];
  let roles: string[] = ["member"];

  beforeAll(async () => {
    process.env.DATABASE_URL ??= "postgresql://nobody:nobody@127.0.0.1:1/none";
    Object.assign(process.env, FULL);
    const { fetcher } = fakeZitadel({
      "POST /v2/users": (b) => [200, { result: JSON.stringify(b).includes("ada@example.org") ? [person] : [] }],
      "POST /v2/sessions": (b) =>
        b.checks.password.password === "right" ? [201, { sessionId: "s1", sessionToken: "t1" }] : [400, { message: "invalid", details: [{ id: "COMMAND-3M0fs", message: "Errors.User.Password.Invalid" }] }],
      "PATCH /v2/sessions/s1": (b) => (b.checks.totp.code === "123456" ? [200, { sessionToken: "t2" }] : [400, { message: "invalid", details: [{ id: "COMMAND-8isk2", message: "Errors.User.MFA.OTP.InvalidCode" }] }]),
      "DELETE /v2/sessions/s1": () => [200, {}],
      "POST /management/v1/users/grants/_search": () => [200, { result: [{ roleKeys: roles }] }],
      "GET /v2/users/u1/authentication_methods": () => [200, { authMethodTypes: ["AUTHENTICATION_METHOD_TYPE_PASSWORD", ...methods] }],
      "POST /v2/users/u1/password_reset": () => [200, {}],
    });
    vi.stubGlobal("fetch", fetcher);
    vi.resetModules();
    const m = await import("@server/app");
    app = m.app;
    mode = m.signInMode;
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    process.env = saved;
    vi.resetModules();
  });

  const post = (path: string, json: unknown, cookie?: string) =>
    app.request(`/api${path}`, { method: "POST", headers: { host: "localhost", "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(json) });

  it("says so, and has no account list or pick-an-account route", async () => {
    expect(mode).toBe("zitadel");
    expect(await (await app.request("/api/session/mode")).json()).toEqual({ mode: "zitadel", google: false });
    // No Google identity provider set: its routes are not there.
    expect((await app.request("/api/session/google", { headers: { host: "localhost" } })).status).toBe(404);
    expect((await app.request("/api/accounts")).status).toBe(401);
    const pick = await post("/session", { user: "U-ABCD" });
    expect(pick.status).not.toBe(201);
    expect(await pick.json()).not.toHaveProperty("id");
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrong = await post("/session/password", { email: "ada@example.org", password: "nope" });
    const unknown = await post("/session/password", { email: "who@example.org", password: "nope" });
    expect(wrong.status).toBe(400);
    expect(unknown.status).toBe(400);
    expect((await wrong.json()).error).toBe((await unknown.json()).error);
  });

  it("lets in someone with no role in the project, as a member", async () => {
    roles = [];
    // With an authenticator app it stops at the code, before the database: far enough to see they were not refused.
    methods = ["AUTHENTICATION_METHOD_TYPE_TOTP"];
    try {
      const res = await post("/session/password", { email: "ada@example.org", password: "right" });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ needs: "code" });
    } finally {
      roles = ["member"];
      methods = [];
    }
  });

  it("asks for the code when they use an authenticator app, and checks it", async () => {
    methods = ["AUTHENTICATION_METHOD_TYPE_TOTP"];
    try {
      const res = await post("/session/password", { email: "ada@example.org", password: "right" });
      expect(await res.json()).toEqual({ needs: "code" });
      const cookie = /pp_signin_step=[^;]+/.exec(res.headers.get("set-cookie") ?? "")![0];
      expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/);
      const bad = await post("/session/code", { code: "000000" }, cookie);
      expect(bad.status).toBe(400);
      // No step cookie: start again.
      expect((await post("/session/code", { code: "123456" })).status).toBe(409);
    } finally {
      methods = [];
    }
  });

  it("never lets a password alone through for a second factor it cannot ask for", async () => {
    methods = ["AUTHENTICATION_METHOD_TYPE_U2F"];
    try {
      const res = await post("/session/password", { email: "ada@example.org", password: "right" });
      expect(res.status).toBe(403);
    } finally {
      methods = [];
    }
  });

  it("answers ok to forgot-password whether or not the email has an account", async () => {
    expect((await post("/session/forgot", { email: "ada@example.org" })).status).toBe(200);
    expect((await post("/session/forgot", { email: "who@example.org" })).status).toBe(200);
  });
});

describe("Sign in with Google", () => {
  let app: typeof import("@server/app")["app"];
  const saved = { ...process.env };
  let started: any = null;

  beforeAll(async () => {
    process.env.DATABASE_URL ??= "postgresql://nobody:nobody@127.0.0.1:1/none";
    Object.assign(process.env, FULL, { ZITADEL_GOOGLE_IDP_ID: "idp-google" });
    const { fetcher } = fakeZitadel({
      "POST /v2/idp_intents": (b) => {
        started = b;
        return [200, { authUrl: "https://accounts.google.com/o/oauth2/auth?x=1" }];
      },
    });
    vi.stubGlobal("fetch", fetcher);
    vi.resetModules();
    app = (await import("@server/app")).app;
  });

  afterAll(() => {
    vi.unstubAllGlobals();
    process.env = saved;
    vi.resetModules();
  });

  const get = (path: string, cookie?: string) => app.request(`/api${path}`, { headers: { host: "localhost", ...(cookie ? { cookie } : {}) } });

  it("is offered on the sign-in page", async () => {
    expect(await (await get("/session/mode")).json()).toEqual({ mode: "zitadel", google: true });
  });

  it("goes to Google with this site's own way back, and marks the browser", async () => {
    const res = await get("/session/google?next=/printers");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://accounts.google.com/o/oauth2/auth?x=1");
    expect(res.headers.get("set-cookie")).toMatch(/pp_google=.+HttpOnly/i);
    expect(started).toEqual({
      idpId: "idp-google",
      urls: { successUrl: "https://print.example/api/session/google/back", failureUrl: "https://print.example/sign-in?google=failed" },
    });
  });

  it("reads the domains that may get an account", () => {
    expect(zitadelConfig({ ...FULL, ZITADEL_GOOGLE_DOMAINS: " @Ashoka.edu.in, example.org ,," })!.googleDomains).toEqual(["ashoka.edu.in", "example.org"]);
    expect(zitadelConfig(FULL)!.googleDomains).toEqual([]);
  });

  it("refuses a way back it did not start (a link from someone else)", async () => {
    const res = await get("/session/google/back?id=i1&token=t1&user=u1");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://print.example/sign-in?google=again");
  });
});
