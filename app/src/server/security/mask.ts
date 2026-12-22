const HIDDEN = "***";
const SECRET_PARAM = /pass|pwd|token|key|secret|auth|sig/i;

/** An address with any login hidden: the password in `user:pass@host`, and secret-looking query values. Safe to show. */
export function maskUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.password) u.password = HIDDEN;
    else if (u.username) u.username = HIDDEN;
    for (const key of [...u.searchParams.keys()]) if (SECRET_PARAM.test(key)) u.searchParams.set(key, HIDDEN);
    return u.toString();
  } catch {
    return url.replace(/\/\/[^/@]*@/, `//${HIDDEN}@`);
  }
}
