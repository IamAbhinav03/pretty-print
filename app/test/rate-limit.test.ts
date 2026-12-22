import { Hono } from "hono";
import { describe, expect, it } from "vitest";

import { RateLimiter, StreamCap, TOO_MANY, rateLimit } from "@server/security/rate-limit";

describe("RateLimiter", () => {
  it("lets a window's worth through, then says how long to wait", () => {
    let now = 1_000_000;
    const limiter = new RateLimiter(() => now);
    for (let i = 0; i < 3; i++) expect(limiter.hit("ip", 3).ok).toBe(true);
    const over = limiter.hit("ip", 3);
    expect(over.ok).toBe(false);
    expect(over.retryAfter).toBe(60);
    now += 20_000;
    expect(limiter.hit("ip", 3).retryAfter).toBe(40);
    now += 40_000;
    expect(limiter.hit("ip", 3).ok).toBe(true);
  });

  it("counts keys apart", () => {
    const limiter = new RateLimiter(() => 0);
    expect(limiter.hit("a", 1).ok).toBe(true);
    expect(limiter.hit("a", 1).ok).toBe(false);
    expect(limiter.hit("b", 1).ok).toBe(true);
  });

  it("forgets windows that are over", () => {
    let now = 0;
    const limiter = new RateLimiter(() => now);
    for (let i = 0; i < 100; i++) limiter.hit(`k${i}`, 5);
    expect(limiter.size).toBe(100);
    now += 30_000;
    limiter.sweep();
    expect(limiter.size).toBe(100);
    now += 31_000;
    limiter.sweep();
    expect(limiter.size).toBe(0);
  });
});

describe("StreamCap", () => {
  it("holds a person to their open streams", () => {
    const cap = new StreamCap();
    for (let i = 0; i < 4; i++) expect(cap.tryOpen("u", 4)).toBe(true);
    expect(cap.tryOpen("u", 4)).toBe(false);
    expect(cap.tryOpen("v", 4)).toBe(true);
    cap.close("u");
    expect(cap.tryOpen("u", 4)).toBe(true);
  });
});

describe("the middleware", () => {
  const build = (who: { id: string } | null) => {
    const limiter = new RateLimiter(() => 0);
    const app = new Hono();
    app.use("*", rateLimit(async () => who, limiter, new StreamCap()));
    app.all("*", (c) => c.json({ ok: true }));
    return app;
  };

  it("answers 429 with Retry-After and plain words past 10 sign-ins a minute", async () => {
    const app = build(null);
    for (let i = 0; i < 10; i++) expect((await app.request("/api/session", { method: "POST" })).status).toBe(200);
    const res = await app.request("/api/session", { method: "POST" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(await res.json()).toEqual({ error: TOO_MANY });
  });

  it("limits uploads per person to 30 a minute, apart from other writes", async () => {
    const app = build({ id: "u1" });
    for (let i = 0; i < 30; i++) expect((await app.request("/api/uploads", { method: "POST" })).status).toBe(200);
    expect((await app.request("/api/uploads", { method: "POST" })).status).toBe(429);
    expect((await app.request("/api/jobs", { method: "POST" })).status).toBe(200);
  });

  it("limits other writes to 120 a minute", async () => {
    const app = build({ id: "u1" });
    for (let i = 0; i < 120; i++) await app.request("/api/jobs", { method: "PATCH" });
    expect((await app.request("/api/jobs", { method: "PATCH" })).status).toBe(429);
  });

  it("limits reads to 600 a minute per address", async () => {
    const app = build(null);
    for (let i = 0; i < 600; i++) await app.request("/api/queue");
    expect((await app.request("/api/queue")).status).toBe(429);
  });

  it("caps open camera feeds per person, and frees one when it closes", async () => {
    const streams = new StreamCap();
    const app = new Hono();
    app.use("*", rateLimit(async () => ({ id: "u1" }), new RateLimiter(() => 0), streams));
    app.get("/api/printers/:code/camera", () => new Response(new ReadableStream({ start() {} }), { headers: { "content-type": "multipart/x-mixed-replace; boundary=x" } }));
    const open: Response[] = [];
    for (let i = 0; i < 4; i++) open.push(await app.request("/api/printers/M-1/camera"));
    expect(open.every((r) => r.status === 200)).toBe(true);
    const fifth = await app.request("/api/printers/M-1/camera");
    expect(fifth.status).toBe(429);
    await open[0]!.body!.cancel();
    expect(streams.count("u1")).toBe(3);
    expect((await app.request("/api/printers/M-1/camera")).status).toBe(200);
  });
});
