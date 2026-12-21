import { redirect } from "next/navigation";

import { getRole, ROLE_HOME } from "@/lib/role";

/** No landing page: each role starts where its work is. */
export default async function Home() {
  redirect(ROLE_HOME[await getRole()]);
}
