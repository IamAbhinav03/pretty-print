import { and, eq, isNull } from "drizzle-orm";

import { db } from "@server/db";
import { users, type User } from "@server/db/schema";
import { HttpError } from "@server/http";
import { isUniqueViolation, withCode } from "@server/ids";
import type { Role } from "@shared/api";

/** Who Zitadel says signed in. */
export type ZitadelUser = { id: string; email: string; name: string };

/**
 * Our row for someone Zitadel just vouched for. Found by their Zitadel id;
 * the first time, an account with the same email is taken over (so people
 * keep their jobs and plates), or a new one is made. Name, email and role
 * follow Zitadel at every sign-in.
 */
export async function localUserFor(person: ZitadelUser, role: Role): Promise<User> {
  const fresh = { name: person.name, email: person.email, role };
  const [known] = await db.select().from(users).where(eq(users.zitadelId, person.id)).limit(1);
  try {
    if (known) {
      const [row] = await db.update(users).set(fresh).where(eq(users.id, known.id)).returning();
      return row!;
    }
    const [linked] = await db
      .update(users)
      .set({ ...fresh, zitadelId: person.id })
      .where(and(eq(users.email, person.email), isNull(users.zitadelId)))
      .returning();
    if (linked) return linked;
    return await withCode("user", async (code) => {
      const [row] = await db
        .insert(users)
        .values({ ...fresh, code, zitadelId: person.id })
        .returning();
      return row!;
    });
  } catch (error) {
    // Their email already belongs to another Zitadel person's account here.
    if (isUniqueViolation(error, "users_email")) throw new HttpError(409, "Another account here already uses that email. Ask an admin to sort it out.");
    throw error;
  }
}
