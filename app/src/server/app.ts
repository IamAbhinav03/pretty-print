import fs from "node:fs";
import path from "node:path";

import { serveStatic } from "@hono/node-server/serve-static";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";

import { db } from "@server/db";
import { onAnnounce } from "@server/events";
import { HttpError, body, roleOf, setRole, userFor } from "@server/http";
import { jobRoutes } from "@server/routes/jobs";
import { plateRoutes } from "@server/routes/plates";
import { printerRoutes } from "@server/routes/printers";
import { uploadRoutes } from "@server/routes/uploads";
import { slicerHealth } from "@server/slicer";
import { UploadError } from "@server/storage";
import type { ApiError, Me, Topic } from "@shared/api";

const SITE = path.resolve(process.env.SITE_DIR ?? "dist/client");

const api = new Hono()
  .get("/health", async (c) => {
    const [database, slicer] = await Promise.allSettled([db.execute(sql`select 1`), slicerHealth()]);
    const ok = database.status === "fulfilled";
    return c.json({ app: "ok", database: ok ? "ok" : "down", slicer: slicer.status === "fulfilled" ? slicer.value : { ok: false } }, ok ? 200 : 503);
  })

  .get("/me", async (c) => {
    const user = await userFor(roleOf(c));
    return c.json({ role: user.role, id: user.id, name: user.name } satisfies Me);
  })
  .put("/me/role", async (c) => {
    const { role } = await body(c, z.object({ role: z.enum(["admin", "user"]) }));
    setRole(c, role);
    const user = await userFor(role);
    return c.json({ role: user.role, id: user.id, name: user.name } satisfies Me);
  })

  /**
   * Live updates: one "changed" event naming the topic each time something
   * moves. Bursts are gathered, so a chatty printer costs one refetch, not ten.
   */
  .get("/events", (c) =>
    streamSSE(c, async (stream) => {
      const waiting = new Set<Topic>();
      let wake = () => {};
      const stop = onAnnounce((topic) => {
        waiting.add(topic);
        wake();
      });
      stream.onAbort(() => {
        stop();
        wake();
      });
      await stream.writeSSE({ event: "hello", data: "" });
      while (!stream.aborted) {
        if (waiting.size === 0) {
          // Wake on news, or every 25 s to keep proxies from closing a quiet stream.
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 25_000);
            wake = () => {
              clearTimeout(timer);
              resolve();
            };
          });
          if (stream.aborted) break;
          await stream.sleep(150);
        }
        const topics = [...waiting];
        waiting.clear();
        await stream.writeSSE({ event: topics.length ? "changed" : "ping", data: topics.join(",") });
      }
    }),
  )

  .route("/jobs", jobRoutes)
  .route("/uploads", uploadRoutes)
  .route("/plates", plateRoutes)
  .route("/printers", printerRoutes)
  .all("*", (c) => c.json({ error: "That is not here." } satisfies ApiError, 404));

export const app = new Hono();

app.onError((error, c) => {
  if (error instanceof HttpError) {
    return c.json({ error: error.message, fields: error.fields, detail: error.detail } satisfies ApiError, error.status);
  }
  if (error instanceof UploadError) return c.json({ error: error.message } satisfies ApiError, error.status as 400);
  console.error(`[api] ${c.req.method} ${c.req.path}:`, error);
  return c.json({ error: "Something broke on our side. Try again." } satisfies ApiError, 500);
});

app.route("/api", api);

// The site. Built files have a hash in their name, so they can be cached for good.
app.use(
  "*",
  serveStatic({
    root: path.relative(process.cwd(), SITE) || ".",
    onFound: (file, c) => c.header("cache-control", /[\\/]assets[\\/]/.test(file) ? "public, max-age=31536000, immutable" : "no-cache"),
  }),
);
// Every other address is a page of the single-page app.
app.get("*", (c) => {
  const index = path.join(SITE, "index.html");
  if (path.extname(c.req.path) || !fs.existsSync(index)) return c.text("Not found", 404);
  return c.html(fs.readFileSync(index, "utf8"), 200, { "cache-control": "no-cache" });
});
