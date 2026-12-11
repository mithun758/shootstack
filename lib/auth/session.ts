import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "@/lib/db/client";

/**
 * Dev-only session. Phone OTP is deferred; this sits behind getSession() so a real
 * provider can replace it without touching pages or guards. Disabled in production.
 */
export const SESSION_COOKIE = "ss_session";

function secret(): string {
  const s = process.env.AUTH_DEV_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_DEV_SECRET is not set");
  return s;
}

function sign(userId: string): string {
  return createHmac("sha256", secret()).update(userId).digest("hex");
}

export function encodeSession(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

export function decodeSession(value: string | undefined): string | null {
  if (!value) return null;
  const [userId, sig] = value.split(".");
  if (!userId || !sig) return null;
  const expected = Buffer.from(sign(userId));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return userId;
}

export function devAuthEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

/** One database lookup per request, however many layouts, pages and actions ask for the session. */
const loadUser = cache(async (userId: string) => {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== "ACTIVE") return null;
  // Only creators have a profile, so every other role skips that query.
  const creator = user.role === "CREATOR" ? await db.creatorProfile.findUnique({ where: { userId: user.id } }) : null;
  return { ...user, creator };
});

export async function getSession() {
  if (!devAuthEnabled()) return null;
  const jar = await cookies();
  const userId = decodeSession(jar.get(SESSION_COOKIE)?.value);
  return userId ? loadUser(userId) : null;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** Sets the session cookie. Used by dev sign-in and sign-up; a real OTP check will sit in front of it later. */
export async function startSession(userId: string) {
  (await cookies()).set(SESSION_COOKIE, encodeSession(userId), { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 12 });
}
