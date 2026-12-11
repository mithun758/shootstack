"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { requestOtp, verifyOtp } from "@/lib/db/otp";
import { OTP, hashIp, maskPhone, normalisePhone } from "@/lib/auth/otp";
import { SESSION_COOKIE, startSession } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/roles";
import { safeNext } from "@/lib/auth/next-url";
import { DEMO_PERSONAS } from "@/prisma/demo-world";

export type CodeResult =
  | { ok: true; masked: string; resendInSeconds: number; expiresInSeconds: number }
  | { ok: false; message: string; retryInSeconds?: number };
export type VerifyFailure = { ok: false; reason: "wrong" | "expired" | "locked" | "none" | "phone"; message: string; attemptsLeft?: number };

const ipHash = async () => {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return hashIp(ip);
};

const WORDS: Record<VerifyFailure["reason"], string> = {
  wrong: "That code is not right.", expired: "That code has expired. Ask for a new one.", locked: "Too many tries. Ask for a new code.",
  none: "That code did not work. Ask for a new one.", phone: "Enter a 10 digit Indian mobile number.",
};

/**
 * Sends a code. For sign-in, a number with no account is told exactly what a number with one is told, so this cannot be
 * used to find out who has an account. For sign-up, a number that already has one is refused, which the form says plainly.
 */
export async function requestCodeAction(input: { phone: string; purpose: "login" | "signup" }): Promise<CodeResult> {
  const parsed = z.object({ phone: z.string().max(40), purpose: z.enum(["login", "signup"]) }).safeParse(input);
  const e164 = parsed.success ? normalisePhone(parsed.data.phone) : null;
  if (!parsed.success || !e164) return { ok: false, message: WORDS.phone };
  const user = await db.user.findUnique({ where: { phone: e164 }, select: { status: true } });
  if (parsed.data.purpose === "signup" && user) return { ok: false, message: "That number already has an account. Sign in instead" };
  if (parsed.data.purpose === "login" && (!user || user.status !== "ACTIVE")) return { ok: true, masked: maskPhone(e164), resendInSeconds: OTP.RESEND_MS / 1000, expiresInSeconds: OTP.TTL_MS / 1000 };
  const r = await requestOtp(e164, { ipHash: await ipHash() });
  if (!r.ok) return r.reason === "wait" ? { ok: true, masked: maskPhone(e164), resendInSeconds: r.retryInSeconds ?? 60, expiresInSeconds: OTP.TTL_MS / 1000 } : { ok: false, message: r.message, retryInSeconds: r.retryInSeconds };
  return { ok: true, masked: maskPhone(e164), resendInSeconds: r.resendInSeconds, expiresInSeconds: r.expiresInSeconds };
}

/** Checks the code and, if it is right, starts the session and goes where the person was heading. */
export async function loginAction(input: { phone: string; code: string; next?: string }): Promise<VerifyFailure> {
  const e164 = normalisePhone(input.phone ?? "");
  if (!e164) return { ok: false, reason: "phone", message: WORDS.phone };
  const code = String(input.code ?? "").replace(/\D/g, "");
  if (code.length !== OTP.LENGTH) return { ok: false, reason: "wrong", message: "Enter all six digits." };
  const v = await verifyOtp(e164, code);
  if (!v.ok) return { ok: false, reason: v.reason, message: WORDS[v.reason], attemptsLeft: v.reason === "wrong" ? v.attemptsLeft : undefined };
  const user = await db.user.findUnique({ where: { phone: e164 } });
  if (!user || user.status !== "ACTIVE") return { ok: false, reason: "none", message: WORDS.none };
  await startSession(user.id);
  redirect(safeNext(input.next, ROLE_HOME[user.role]));
}

/**
 * Demo deployments only: signs in as one of the seeded personas. It goes through the same code request and the same
 * verification as everyone else, using the fixed test code. It does nothing at all when demo mode is off.
 */
export async function demoSignInAction(persona: "renter" | "admin"): Promise<VerifyFailure | void> {
  if (process.env.DEMO_MODE !== "1") return { ok: false, reason: "none", message: "Demo sign-in is not switched on." };
  const phone = DEMO_PERSONAS[persona]?.phone;
  if (!phone) return { ok: false, reason: "none", message: WORDS.none };
  await requestOtp(phone, { ipHash: await ipHash() }); // a wait is fine: an unspent test code is still good
  return loginAction({ phone, code: OTP.TEST_CODE });
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
