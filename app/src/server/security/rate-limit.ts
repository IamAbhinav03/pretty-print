import type { Context, MiddlewareHandler } from "hono";

import { clientIp } from "./proxy";

export const TOO_MANY = "Too many requests. Wait a moment and try again.";

/** A fixed window per key, in memory (one instance). The clock is a parameter so tests can move it. */
export class RateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  constructor(private now: () => number = Date.now) {}

  /** Count one request. `ok` is false once `limit` is passed in this window; `retryAfter` is in seconds. */
  hit(key: string, limit: number, windowMs = 60_000): { ok: boolean; retryAfter: number } {
    const now = this.now();
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count++;
    return { ok: bucket.count <= limit, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }

  /** Forget windows that are over, so keys that never come back do not pile up. */
  sweep() {
    const now = this.now();
    for (const [key, bucket] of this.buckets) if (bucket.resetAt <= now) this.buckets.delete(key);
  }

  get size() {
    return this.buckets.size;
  }
}

/** How many long-lived streams (camera feeds) each person has open. */
export class StreamCap {
  private open = new Map<string, number>();
  tryOpen(key: string, max: number): boolean {
    const n = this.open.get(key) ?? 0;
    if (n >= max) return false;
    this.open.set(key, n + 1);
    return true;
  }
  close(key: string) {
    const n = (this.open.get(key) ?? 0) - 1;
    if (n > 0) this.open.set(key, n);
    else this.open.delete(key);
  }
  count(key: string) {
    return this.open.get(key) ?? 0;
  }
}

const num = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const limitsFromEnv = () => ({
  signInPerIp: num("RATE_SIGN_IN_PER_MIN", 10),
  uploadPerUser: num("RATE_UPLOAD_PER_MIN", 30),
  writePerUser: num("RATE_WRITE_PER_MIN", 120),
  readPerIp: num("RATE_READ_PER_MIN", 600),
  cameraPerUser: num("RATE_CAMERAS_PER_USER", 4),
});

const MUTATING = /^(POST|PUT|PATCH|DELETE)$/;
const CAMERA = /^\/printers\/[^/]+\/camera$/;
const UPLOAD = /^\/(uploads|parts\/[^/]+\/picture|plates\/[^/]+\/(picture|printer-picture))(\/|$)/;

/**
 * Mounted at the top of /api. `userOf` says who is signed in (null when no
 * one), so this file knows nothing of sessions.
 */
export function rateLimit(userOf: (c: Context) => Promise<{ id: string } | null>, limiter = new RateLimiter(), streams = new StreamCap()): MiddlewareHandler & { limiter: RateLimiter } {
  const middleware: MiddlewareHandler = async (c, next) => {
    const limits = limitsFromEnv();
    const path = c.req.path.replace(/^\/api/, "");
    const ip = clientIp(c);
    const refuse = (retryAfter: number) => c.json({ error: TOO_MANY }, 429, { "Retry-After": String(retryAfter) });

    if (!MUTATING.test(c.req.method)) {
      const byIp = limiter.hit(`read:ip:${ip}`, limits.readPerIp);
      if (!byIp.ok) return refuse(byIp.retryAfter);
    } else if (c.req.method === "POST" && /^\/session(\/|$)/.test(path)) {
      const byIp = limiter.hit(`signin:ip:${ip}`, limits.signInPerIp);
      if (!byIp.ok) return refuse(byIp.retryAfter);
    } else {
      const user = await userOf(c);
      const uploading = UPLOAD.test(path);
      const hit = user
        ? limiter.hit(`${uploading ? "upload" : "write"}:user:${user.id}`, uploading ? limits.uploadPerUser : limits.writePerUser)
        : limiter.hit(`write:ip:${ip}`, limits.writePerUser);
      if (!hit.ok) return refuse(hit.retryAfter);
    }

    // A camera feed stays open: it counts once per open, and a person may hold only a few at a time.
    if (c.req.method === "GET" && CAMERA.test(path) && c.req.query("check") === undefined) {
      const user = await userOf(c);
      if (user) {
        if (!streams.tryOpen(user.id, limits.cameraPerUser)) return refuse(5);
        let released = false;
        const release = () => {
          if (!released) {
            released = true;
            streams.close(user.id);
          }
        };
        try {
          await next();
        } catch (error) {
          release();
          throw error;
        }
        const res = c.res;
        if (!res.body || !res.headers.get("content-type")?.startsWith("multipart/")) release();
        else {
          const reader = res.body.getReader();
          c.res = new Response(
            new ReadableStream({
              async pull(controller) {
                try {
                  const { done, value } = await reader.read();
                  if (done) (release(), controller.close());
                  else controller.enqueue(value);
                } catch (error) {
                  release();
                  controller.error(error);
                }
              },
              cancel(reason) {
                release();
                return reader.cancel(reason);
              },
            }),
            res,
          );
        }
        return;
      }
    }
    await next();
  };
  return Object.assign(middleware, { limiter });
}

/** Sweep old windows now and then. Does not keep the process alive. */
export function sweepEvery(limiter: RateLimiter, ms = 60_000) {
  setInterval(() => limiter.sweep(), ms).unref();
}
