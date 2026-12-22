import type { MiddlewareHandler } from "hono";

import { publicOrigin } from "./proxy";

const SAFE = /^(GET|HEAD|OPTIONS)$/;

/**
 * Cross-site request forgery: a page on another site must not be able to
 * make a signed-in browser change things. Every write has to come from this
 * app's own address. (hono/csrf only looks at form-like content types; the
 * API reads JSON whatever the header says, so this checks every write.)
 * Requests with no Origin at all (curl, scripts) are not browsers being
 * tricked, but a browser that says it is cross-site is refused anyway.
 */
export const sameOriginOnly: MiddlewareHandler = async (c, next) => {
  if (!SAFE.test(c.req.method)) {
    const origin = c.req.header("origin");
    const site = c.req.header("sec-fetch-site");
    const bad = origin !== undefined ? origin !== publicOrigin(c) : site === "cross-site" || site === "same-site";
    if (bad) return c.json({ error: "That request did not come from this site." }, 403);
  }
  await next();
};
