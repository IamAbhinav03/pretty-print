import type { ReactNode } from "react";

import { getRole, type Role } from "@/lib/role";
import { EmptyState } from "./ui/empty-state";

/**
 * Shows its children only to the given role. Test mode, so the other role
 * gets a plain explanation and a pointer to the tag rather than a 404.
 */
export async function RoleGate({ role, children }: { role: Role; children: ReactNode }) {
  if ((await getRole()) === role) return <>{children}</>;
  return (
    <EmptyState title={role === "admin" ? "This is the admin side" : "This is the member side"}>
      You are acting as {role === "admin" ? "a user" : "an admin"}. Click the role tag at the top right to switch.
    </EmptyState>
  );
}
