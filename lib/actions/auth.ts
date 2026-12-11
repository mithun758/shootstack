"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { SESSION_COOKIE, devAuthEnabled, encodeSession } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/roles";

export async function devSignIn(formData: FormData) {
  if (!devAuthEnabled()) throw new Error("Dev sign-in is disabled");
  const userId = z.string().uuid().parse(formData.get("userId"));
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== "ACTIVE") redirect("/login");
  (await cookies()).set(SESSION_COOKIE, encodeSession(user.id), {
    httpOnly: true, sameSite: "lax", path: "/", secure: false, maxAge: 60 * 60 * 12,
  });
  redirect(ROLE_HOME[user.role]);
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
