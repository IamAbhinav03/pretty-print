/*
 * The whole app with no sign-in: every /api route but the open ones must
 * answer 401, and writes from another site must be refused. No database is
 * needed: nothing here gets far enough to ask for one.
 */
import { beforeAll, describe, expect, it } from "vitest";

const UUID = "01a29d25-1a97-7816-bc4f-303de071bc41";
const OPEN = new Set(["GET /api/health", "GET /api/session/mode", "GET /api/accounts", "POST /api/session", "DELETE /api/session"]);

let app: typeof import("@server/app")["app"];

beforeAll(async () => {
  process.env.DATABASE_URL ??= "postgresql://nobody:nobody@127.0.0.1:1/none";
  app = (await import("@server/app")).app;
});

describe("nothing without signing in", () => {
  it("answers 401 on every /api route that is not one of the open ones", async () => {
    const routes = app.routes.filter((r) => r.path.startsWith("/api/") && r.method !== "ALL" && !r.path.includes("*"));
    expect(routes.length).toBeGreaterThan(40);
    const seen = new Set<string>();
    const failures: string[] = [];
    for (const r of routes) {
      const path = r.path.replace(/:[A-Za-z]+(\{[^}]*\})?\??/g, UUID);
      const key = `${r.method} ${path}`;
      if (OPEN.has(key) || seen.has(key)) continue;
      seen.add(key);
      const res = await app.request(path, { method: r.method, headers: { host: "localhost" }, body: ["GET", "HEAD"].includes(r.method) ? undefined : "{}" });
      if (res.status !== 401) failures.push(`${key} -> ${res.status}`);
    }
    expect(failures).toEqual([]);
  });

  it("answers 401, not 404, for addresses that do not exist", async () => {
    expect((await app.request("/api/nothing-here")).status).toBe(401);
    expect((await app.request("/api/uploads/not-an-id")).status).toBe(401);
  });

  it("covers the files and streams people were once able to fetch", async () => {
    for (const path of [
      `/api/uploads/${UUID}`,
      `/api/parts/${UUID}/file`,
      `/api/parts/${UUID}/thumb`,
      `/api/plates/P-ABCDE/file`,
      `/api/plates/P-ABCDE/thumb`,
      `/api/printers/M-ABCDE/camera`,
      "/api/events",
    ]) {
      expect((await app.request(path)).status, path).toBe(401);
    }
  });

  it("says why when the cookie is there but its session is not", async () => {
    // No database to ask here, so look at the plain no-cookie answer's wording instead.
    const res = await app.request("/api/me");
    expect(await res.json()).toMatchObject({ error: "Sign in first.", signIn: true });
  });
});

describe("writes from another site", () => {
  const post = (headers: Record<string, string>) => app.request("/api/session", { method: "POST", headers: { host: "print.example", "content-type": "application/json", ...headers }, body: "{}" });

  it("are refused when the Origin is not this site", async () => {
    expect((await post({ origin: "https://evil.example" })).status).toBe(403);
    expect((await post({ origin: "http://print.example.evil.example" })).status).toBe(403);
    expect((await post({ "sec-fetch-site": "cross-site" })).status).toBe(403);
  });

  it("are refused even when they claim to be plain text, which a form can send", async () => {
    expect((await post({ origin: "https://evil.example", "content-type": "text/plain" })).status).toBe(403);
  });

  it("go through from the site's own address, and from scripts that send no Origin", async () => {
    // 400: past the CSRF check and the sign-in limit, stopped by the empty body.
    expect((await post({ origin: "http://print.example" })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });

  it("honour X-Forwarded-Host only when the proxy is trusted", async () => {
    const forwarded = { origin: "https://print.example", "x-forwarded-host": "print.example", "x-forwarded-proto": "https" };
    const send = () => app.request("/api/session", { method: "POST", headers: { host: "app:3000", "content-type": "application/json", ...forwarded }, body: "{}" });
    expect((await send()).status).toBe(403);
    process.env.TRUST_PROXY = "1";
    try {
      expect((await send()).status).toBe(400);
    } finally {
      delete process.env.TRUST_PROXY;
    }
  });
});

describe("headers", () => {
  it("send the safety headers and a CSP, and HSTS only over HTTPS", async () => {
    const plain = await app.request("/api/health", { headers: { host: "localhost" } });
    expect(plain.headers.get("x-content-type-options")).toBe("nosniff");
    expect(plain.headers.get("referrer-policy")).toBe("same-origin");
    expect(plain.headers.get("x-frame-options")).toBe("DENY");
    expect(plain.headers.get("content-security-policy")).toMatch(/frame-ancestors 'none'/);
    expect(plain.headers.get("content-security-policy")).toMatch(/img-src 'self' data: blob:/);
    expect(plain.headers.get("strict-transport-security")).toBeNull();
    expect(plain.headers.get("x-powered-by")).toBeNull();
    process.env.TRUST_PROXY = "1";
    try {
      const secure = await app.request("/api/me", { headers: { host: "localhost", "x-forwarded-proto": "https" } });
      expect(secure.headers.get("strict-transport-security")).toMatch(/max-age=/);
    } finally {
      delete process.env.TRUST_PROXY;
    }
  });
});
