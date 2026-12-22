import type { Context } from "hono";

/*
 * TLS ends at a reverse proxy in front of the app. Its headers are only
 * believed when TRUST_PROXY=1, otherwise anyone could claim to be anyone.
 */
export const trustProxy = () => process.env.TRUST_PROXY === "1";

const first = (value: string | undefined) => value?.split(",")[0]?.trim() || undefined;

/** The caller's address: X-Forwarded-For's first hop behind a trusted proxy, else the socket's. */
export function clientIp(c: Context): string {
  if (trustProxy()) {
    const forwarded = first(c.req.header("x-forwarded-for"));
    if (forwarded) return forwarded;
  }
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  return env?.incoming?.socket?.remoteAddress ?? "unknown";
}

export function isHttps(c: Context): boolean {
  if (process.env.COOKIE_SECURE === "1") return true;
  if (trustProxy() && first(c.req.header("x-forwarded-proto"))?.toLowerCase() === "https") return true;
  return new URL(c.req.url).protocol === "https:";
}

/** The address people typed to reach this app, as scheme://host. */
export function publicOrigin(c: Context): string {
  const host = (trustProxy() ? first(c.req.header("x-forwarded-host")) : undefined) ?? c.req.header("host") ?? new URL(c.req.url).host;
  const proto = trustProxy() ? (first(c.req.header("x-forwarded-proto")) ?? new URL(c.req.url).protocol.replace(":", "")) : new URL(c.req.url).protocol.replace(":", "");
  return `${proto}://${host}`;
}
