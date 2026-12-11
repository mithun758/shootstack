import "server-only";
import { timingSafeEqual } from "node:crypto";
import { db } from "./client";
import { OTP, hashCode, hashPhone, isTestNumber, newCode, secondsUntil } from "@/lib/auth/otp";
import { getOtpSender } from "@/lib/services/otp-sender";

export type RequestResult =
  | { ok: true; resendInSeconds: number; expiresInSeconds: number }
  | { ok: false; reason: "wait" | "rate" | "send"; message: string; retryInSeconds?: number };

const HOUR = 3_600_000;

/**
 * Issues a code. A number gets one every 60 seconds, six an hour; an address twenty an hour. Only hashes are stored.
 * Test numbers use the fixed code and no message is sent (see isTestNumber for where that is allowed).
 */
export async function requestOtp(e164: string, o: { ipHash?: string | null; now?: Date } = {}): Promise<RequestResult> {
  const now = o.now ?? new Date();
  const phoneHash = hashPhone(e164);
  const [latest, perNumber, perIp] = await Promise.all([
    db.otpChallenge.findFirst({ where: { phoneHash, consumedAt: null }, orderBy: { createdAt: "desc" } }),
    db.otpChallenge.count({ where: { phoneHash, createdAt: { gt: new Date(now.getTime() - HOUR) } } }),
    o.ipHash ? db.otpChallenge.count({ where: { ipHash: o.ipHash, createdAt: { gt: new Date(now.getTime() - HOUR) } } }) : Promise.resolve(0),
  ]);
  if (latest && latest.resendAfter > now) {
    const s = secondsUntil(latest.resendAfter, now);
    return { ok: false, reason: "wait", retryInSeconds: s, message: "A code was just sent." };
  }
  const test = isTestNumber(e164);
  // Test numbers are exempt from the hourly caps (a demo switches personas all day); the wait between codes still applies.
  if (!test && (perNumber >= OTP.PER_NUMBER_PER_HOUR || perIp >= OTP.PER_IP_PER_HOUR)) return { ok: false, reason: "rate", retryInSeconds: 600, message: "Too many codes requested. Try again in a few minutes." };

  const code = test ? OTP.TEST_CODE : newCode();
  if (!test) {
    const sent = await getOtpSender().send(e164, code);
    if (!sent.ok) return { ok: false, reason: "send", message: sent.message };
  }
  await db.otpChallenge.create({ data: { phoneHash, ipHash: o.ipHash ?? null, codeHash: hashCode(e164, code), expiresAt: new Date(now.getTime() + OTP.TTL_MS), resendAfter: new Date(now.getTime() + OTP.RESEND_MS) } });
  return { ok: true, resendInSeconds: OTP.RESEND_MS / 1000, expiresInSeconds: OTP.TTL_MS / 1000 };
}

export type VerifyResult = { ok: true } | { ok: false; reason: "none" | "expired" | "locked" | "wrong"; attemptsLeft?: number };

/** Checks a code against the newest unused challenge for the number. A wrong guess counts; five locks it; a right one is spent at once. */
export async function verifyOtp(e164: string, code: string, now = new Date()): Promise<VerifyResult> {
  const phoneHash = hashPhone(e164);
  const c = await db.otpChallenge.findFirst({ where: { phoneHash, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!c) return { ok: false, reason: "none" };
  if (c.expiresAt <= now) return { ok: false, reason: "expired" };
  if (c.attempts >= OTP.MAX_ATTEMPTS) return { ok: false, reason: "locked" };
  const given = Buffer.from(hashCode(e164, code)), want = Buffer.from(c.codeHash);
  const match = given.length === want.length && timingSafeEqual(given, want);
  if (!match) {
    const next = await db.otpChallenge.update({ where: { id: c.id }, data: { attempts: { increment: 1 } } });
    return next.attempts >= OTP.MAX_ATTEMPTS ? { ok: false, reason: "locked" } : { ok: false, reason: "wrong", attemptsLeft: OTP.MAX_ATTEMPTS - next.attempts };
  }
  // Spent exactly once, even if two requests race: only the one that flips consumedAt wins.
  const spent = await db.otpChallenge.updateMany({ where: { id: c.id, consumedAt: null }, data: { consumedAt: now } });
  return spent.count === 1 ? { ok: true } : { ok: false, reason: "none" };
}
