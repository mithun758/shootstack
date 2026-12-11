import "server-only";
import { maskPhone } from "@/lib/auth/otp";

export interface OtpSender { name: string; send(e164: string, code: string): Promise<{ ok: true } | { ok: false; message: string }> }

/** Development only: the code goes to the server log, next to a masked number. It is refused in production. */
export const consoleOtpSender: OtpSender = {
  name: "console",
  async send(e164, code) {
    if (process.env.NODE_ENV === "production") return { ok: false, message: "Sign-in codes cannot be sent from here yet." };
    console.log(`[otp] ${maskPhone(e164)} code ${code}`);
    return { ok: true };
  },
};

/**
 * The real SMS adapter goes here once a provider is chosen (it takes an API key, a sender ID and an approved DLT
 * template in India). Until then production has no way to deliver a code, and says so plainly rather than pretending.
 */
export const unconfiguredOtpSender: OtpSender = {
  name: "unconfigured",
  async send() { return { ok: false, message: "Sign-in by code is not switched on for this site yet." }; },
};

export function getOtpSender(): OtpSender {
  return process.env.NODE_ENV === "production" ? unconfiguredOtpSender : consoleOtpSender;
}
