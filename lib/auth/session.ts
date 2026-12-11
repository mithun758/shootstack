import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "@/lib/db/client";

/**
 * The session: a signed cookie that names the user. It is only ever set after a one-time code has been verified.
 * Everything else asks getSession(), so the way people prove who they are can change without touching a page.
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

let warned = false;
export function devAuthEnabled(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  // Performance runs measure a production build, which still needs a way in. This is never honoured on Vercel,
  // and must never be set on a real deployment: it lets anyone sign in as any seeded account.
  if (process.env.PERF_DEV_AUTH === "1" && !process.env.VERCEL) {
    if (!warned) { warned = true; console.warn("PERF_DEV_AUTH is on: dev sign-in is open in this production build. Use it only for local performance runs."); }
    return true;
  }
  return false;
}

/** One database lookup per request, however many layouts, pages and actions ask for the session. */
const loadUser = cache(async (userId: string) => {
  // One query, whatever the role: the user and (for creators) the profile together. Every page waits on this first.
  return db.user.findFirst({ relationLoadStrategy: "join", where: { id: userId, status: "ACTIVE" }, include: { creator: true } });
});

export async function getSession() {
  // Reading the cookie first makes every page that asks who is signed in render per request. Without it, a build
  // with sign-in off would freeze those pages into static redirects.
  const jar = await cookies();
  const userId = decodeSession(jar.get(SESSION_COOKIE)?.value);
  return userId ? loadUser(userId) : null;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** Sets the session cookie. Called only after a verified one-time code (sign-in) or a verified sign-up. */
export async function startSession(userId: string) {
  (await cookies()).set(SESSION_COOKIE, encodeSession(userId), { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" && process.env.PERF_DEV_AUTH !== "1", maxAge: 60 * 60 * 12 });
}
