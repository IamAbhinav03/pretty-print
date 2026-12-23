/*
 * Which sign-in an install gets, and the Zitadel (OIDC with PKCE) sign-in up
 * to the point where it would touch the database. Zitadel is a fake fetch.
 */
import crypto from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { AuthConfigError, zitadelConfig } from "@server/auth/config";
import { Oidc, OidcError, personFrom } from "@server/auth/oidc";

const FULL = { ZITADEL_URL: "https://auth.example.org/", ZITADEL_CLIENT_ID: "client-1", ZITADEL_PROJECT_ID: "proj-1", APP_URL: "https://print.example" };
const ISSUER = "https://auth.example.org";
const DISCOVERY = {
  issuer: ISSUER,
  authorization_endpoint: `${ISSUER}/oauth/v2/authorize`,
  token_endpoint: `${ISSUER}/oauth/v2/token`,
  userinfo_endpoint: `${ISSUER}/oidc/v1/userinfo`,
  end_session_endpoint: `${ISSUER}/oidc/v1/end_session`,
};

const jwt = (claims: object) => `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;

type Call = { url: string; init: RequestInit };
function fakeZitadel(answers: Record<string, (init: RequestInit) => [number, unknown]>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const answer = answers[new URL(url).pathname];
    if (!answer) return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
    const [status, data] = answer(init);
    return new Response(JSON.stringify(data), { status });
  }) as typeof fetch;
  return { calls, fetcher };
}

describe("the settings decide the sign-in", () => {
  it("is the test list with no Zitadel settings, even with APP_URL", () => {
    expect(zitadelConfig({})).toBeNull();
    expect(zitadelConfig({ APP_URL: "https://print.example" })).toBeNull();
  });

  it("is Zitadel with every setting", () => {
    expect(zitadelConfig(FULL)).toEqual({ url: ISSUER, clientId: "client-1", projectId: "proj-1", appUrl: "https://print.example" });
  });

  it("refuses to start when half set up, naming what is missing", () => {
    expect(() => zitadelConfig({ ZITADEL_URL: ISSUER })).toThrow(AuthConfigError);
    expect(() => zitadelConfig({ ...FULL, ZITADEL_CLIENT_ID: "" })).toThrow(/ZITADEL_CLIENT_ID is missing/);
    expect(() => zitadelConfig({ ...FULL, ZITADEL_URL: "auth" })).toThrow(/not an address/);
  });
});

describe("the OIDC client", () => {
  const config = zitadelConfig(FULL)!;

  it("sends people to Zitadel with PKCE, a state, a nonce, and our project's roles asked for", async () => {
    const oidc = new Oidc(config, fakeZitadel({ "/.well-known/openid-configuration": () => [200, DISCOVERY] }).fetcher);
    const { url, pending } = await oidc.start();
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe(DISCOVERY.authorization_endpoint);
    const q = Object.fromEntries(u.searchParams);
    expect(q).toMatchObject({ client_id: "client-1", redirect_uri: "https://print.example/api/auth/callback", response_type: "code", code_challenge_method: "S256", state: pending.state, nonce: pending.nonce });
    expect(q.code_challenge).toBe(crypto.createHash("sha256").update(pending.verifier).digest("base64url"));
    expect(q.scope).toContain("urn:zitadel:iam:org:project:id:proj-1:aud");
    expect(q.scope).toContain("urn:zitadel:iam:org:projects:roles");
  });

  const pending = { state: "s", nonce: "n", verifier: "v" };
  const tokenAnswer = (claims: object) => (): [number, unknown] => [200, { access_token: "at", id_token: jwt(claims) }];
  const good = { iss: ISSUER, aud: ["client-1", "proj-1"], nonce: "n", sub: "u1", exp: Math.floor(Date.now() / 1000) + 300 };
  const userinfo = { sub: "u1", email: "Ada@Example.org", name: "Ada L", "urn:zitadel:iam:org:project:proj-1:roles": { admin: { org: "x" } } };

  it("trades the code with the verifier, and reads who it is and their roles", async () => {
    const { calls, fetcher } = fakeZitadel({
      "/.well-known/openid-configuration": () => [200, DISCOVERY],
      "/oauth/v2/token": tokenAnswer(good),
      "/oidc/v1/userinfo": () => [200, userinfo],
    });
    const { person } = await new Oidc(config, fetcher).finish("code-1", pending);
    expect(person).toEqual({ id: "u1", email: "ada@example.org", name: "Ada L", roles: ["admin"] });
    const body = new URLSearchParams(String(calls.find((c) => c.url.endsWith("/token"))!.init.body));
    expect(Object.fromEntries(body)).toEqual({ grant_type: "authorization_code", code: "code-1", redirect_uri: "https://print.example/api/auth/callback", client_id: "client-1", code_verifier: "v" });
  });

  it.each([
    ["another issuer", { iss: "https://evil.example" }],
    ["another application", { aud: "someone-else" }],
    ["a different nonce", { nonce: "x" }],
    ["an old token", { exp: 1000 }],
  ])("refuses an ID token from %s", async (_why, change) => {
    const { fetcher } = fakeZitadel({
      "/.well-known/openid-configuration": () => [200, DISCOVERY],
      "/oauth/v2/token": tokenAnswer({ ...good, ...change }),
      "/oidc/v1/userinfo": () => [200, userinfo],
    });
    await expect(new Oidc(config, fetcher).finish("code-1", pending)).rejects.toBeInstanceOf(OidcError);
  });

  it("finds roles under either claim, and none for a member", () => {
    expect(personFrom({ sub: "a", email: "a@x.org", "urn:zitadel:iam:org:project:roles": { admin: {} } }, "p").roles).toEqual(["admin"]);
    expect(personFrom({ sub: "a", email: "a@x.org", given_name: "Ada", family_name: "L" }, "p")).toEqual({ id: "a", email: "a@x.org", name: "Ada L", roles: [] });
  });

  it("signs out at Zitadel, coming back to our sign-in page", async () => {
    const oidc = new Oidc(config, fakeZitadel({ "/.well-known/openid-configuration": () => [200, DISCOVERY] }).fetcher);
    const url = new URL((await oidc.signOutUrl(null))!);
    expect(Object.fromEntries(url.searchParams)).toEqual({ client_id: "client-1", post_logout_redirect_uri: "https://print.example/sign-in" });
  });
});

describe("an install with Zitadel set up", () => {
  let app: typeof import("@server/app")["app"];
  let mode: string;
  const saved = { ...process.env };

  beforeAll(async () => {
    process.env.DATABASE_URL ??= "postgresql://nobody:nobody@127.0.0.1:1/none";
    Object.assign(process.env, FULL);
    vi.stubGlobal("fetch", fakeZitadel({ "/.well-known/openid-configuration": () => [200, DISCOVERY] }).fetcher);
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

  const get = (path: string, cookie?: string) => app.request(`/api${path}`, { headers: { host: "localhost", ...(cookie ? { cookie } : {}) } });

  it("says so, and has no account list or pick-an-account route", async () => {
    expect(mode).toBe("zitadel");
    expect(await (await get("/session/mode")).json()).toEqual({ mode: "zitadel" });
    expect((await get("/accounts")).status).toBe(401);
    const pick = await app.request("/api/session", { method: "POST", headers: { host: "localhost", "content-type": "application/json" }, body: JSON.stringify({ user: "U-ABCD" }) });
    expect(pick.status).not.toBe(201);
  });

  it("goes to Zitadel's login page and marks the browser", async () => {
    const res = await get("/auth/login?next=/printers");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toMatch(/^https:\/\/auth\.example\.org\/oauth\/v2\/authorize\?/);
    expect(res.headers.get("set-cookie")).toMatch(/pp_oidc=.+HttpOnly/i);
  });

  it("refuses a way back it did not start (a link from someone else)", async () => {
    const res = await get("/auth/callback?code=c&state=s");
    expect(res.headers.get("location")).toBe("https://print.example/sign-in?error=again");
  });

  it("refuses a way back with the wrong state", async () => {
    const start = await get("/auth/login");
    const cookie = start.headers.get("set-cookie")!.split(";")[0]!;
    const res = await get("/auth/callback?code=c&state=wrong", cookie);
    expect(res.headers.get("location")).toBe("https://print.example/sign-in?error=again");
  });

  it("says when Zitadel's page was cancelled", async () => {
    const start = await get("/auth/login");
    const cookie = start.headers.get("set-cookie")!.split(";")[0]!;
    const res = await get("/auth/callback?error=access_denied", cookie);
    expect(res.headers.get("location")).toBe("https://print.example/sign-in?error=denied");
  });
});
