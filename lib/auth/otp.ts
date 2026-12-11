import { createHmac, randomInt } from "node:crypto";

/** The rules of a one-time code. Pure; the table that stores challenges is in lib/db/otp.ts. */
export const OTP = {
  LENGTH: 6,
  TTL_MS: 10 * 60_000,
  RESEND_MS: 60_000,
  MAX_ATTEMPTS: 5,
  /** Codes sent to one number in an hour, and from one address in an hour. */
  PER_NUMBER_PER_HOUR: 6,
  PER_IP_PER_HOUR: 20,
  TEST_CODE: "123456",
} as const;

/** An Indian mobile number in E.164, or null. Accepts spaces, dashes, a leading 0 or +91. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const m = digits.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? `+91${m[1]}` : null;
}

/** +91 98••••3210: enough to recognise, never enough to dial. */
export function maskPhone(e164: string): string {
  const d = e164.replace(/^\+91/, "");
  return d.length === 10 ? `+91 ${d.slice(0, 2)}••••${d.slice(-4)}` : "••••";
}

export const newCode = (): string => String(randomInt(0, 10 ** OTP.LENGTH)).padStart(OTP.LENGTH, "0");

function key(): string {
  const s = process.env.AUTH_DEV_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_DEV_SECRET is not set");
  return s;
}
const hmac = (label: string, value: string) => createHmac("sha256", key()).update(`${label}:${value}`).digest("hex");
/** A hash of an address, so rate limits can count it without keeping it. */
export const hashIp = (ip: string) => hmac("ip", ip);
export const hashPhone = (e164: string) => hmac("phone", e164);
/** Bound to the number, so a code cannot be replayed against another one. */
export const hashCode = (e164: string, code: string) => hmac("code", `${e164}:${code}`);

/**
 * Test numbers use the fixed code, and only where that is safe: development, or a deployment that has said it is a demo.
 * Anywhere else the list is ignored, whatever the environment variable says.
 */
export function isTestNumber(e164: string, env: Record<string, string | undefined> = process.env): boolean {
  const allowed = env.NODE_ENV !== "production" || env.DEMO_MODE === "1";
  if (!allowed) return false;
  // Each entry is a full number, or a prefix ending in * such as +919000*, so a whole test range can be listed at once.
  return (env.OTP_TEST_NUMBERS ?? "").split(",").map((s) => s.trim()).filter(Boolean).some((entry) => {
    if (entry.endsWith("*")) return e164.startsWith(`+${entry.slice(0, -1).replace(/^\+/, "")}`);
    return normalisePhone(entry) === e164;
  });
}

export const secondsUntil = (when: Date, now = new Date()) => Math.max(0, Math.ceil((when.getTime() - now.getTime()) / 1000));
export const countdown = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
