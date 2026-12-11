import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { getSession, type SessionUser } from "./session";
import { loginUrlFor } from "./next-url";

/**
 * Server-side guard. Role and houseId always come from the database row, never the client.
 * Signed out: sent to sign in, and back here afterwards. Signed in as the wrong role: a plain 404, so a renter
 * cannot even tell that an admin page exists.
 */
export async function requireRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect(loginUrlFor((await headers()).get("x-next-path") ?? "/"));
  if (!allowed.includes(user.role)) notFound();
  return user;
}

export function requireHouseId(user: SessionUser): string {
  if (!user.houseId) throw new Error("This account is not linked to a rental house");
  return user.houseId;
}
