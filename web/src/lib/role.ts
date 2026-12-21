import { cookies } from "next/headers";

/**
 * Test-mode roles. There is no login yet: whoever is at the screen picks a
 * role by clicking the tag in the header, and it is kept in a cookie.
 */
export type Role = "admin" | "user";

export const ROLE_COOKIE = "pp_role";

export const ROLE_HOME: Record<Role, string> = {
  user: "/prints",
  admin: "/queue",
};

export function isRole(value: unknown): value is Role {
  return value === "admin" || value === "user";
}

/** The current role, from the cookie. Anyone without one is a user. */
export async function getRole(): Promise<Role> {
  const value = (await cookies()).get(ROLE_COOKIE)?.value;
  return isRole(value) ? value : "user";
}
