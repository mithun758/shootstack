import "server-only";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { getSession, type SessionUser } from "./session";
import { ROLE_HOME } from "./roles";

/** Server-side guard. Role and houseId always come from the database row, never the client. */
export async function requireRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  if (!allowed.includes(user.role)) redirect(ROLE_HOME[user.role]);
  return user;
}

export function requireHouseId(user: SessionUser): string {
  if (!user.houseId) throw new Error("This account is not linked to a rental house");
  return user.houseId;
}
