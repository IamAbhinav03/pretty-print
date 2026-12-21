"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ROLE_COOKIE, ROLE_HOME, getRole, type Role } from "@/lib/role";

/** Flip between user and admin, then land on that role's home. */
export async function toggleRole() {
  const next: Role = (await getRole()) === "admin" ? "user" : "admin";
  (await cookies()).set(ROLE_COOKIE, next, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect(ROLE_HOME[next]);
}
