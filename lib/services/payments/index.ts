import "server-only";
import { RazorpayProvider } from "./razorpay";
import { SimulatedProvider } from "./simulated";
import type { PaymentProvider } from "./types";

const looksReal = (id?: string, secret?: string) => !!id && /^rzp_test_[A-Za-z0-9]{6,}$/.test(id) && !!secret && secret.length >= 8 && !/^x+$/i.test(secret);

let cached: PaymentProvider | null = null;

/**
 * PAYMENT_PROVIDER=razorpay|simulated. With no setting, Razorpay is used when real test keys are present,
 * otherwise the simulator. Live keys are refused everywhere, and the simulator is refused in production.
 */
export function getPaymentProvider(): PaymentProvider {
  if (cached) return cached;
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: secret, PAYMENT_PROVIDER: chosen } = process.env;
  if (keyId?.startsWith("rzp_live_")) throw new Error("Razorpay must run in test mode. Live keys are not allowed.");
  const mode = chosen ?? (looksReal(keyId, secret) ? "razorpay" : "simulated");
  if (mode === "razorpay") {
    if (!looksReal(keyId, secret)) throw new Error("PAYMENT_PROVIDER=razorpay needs real rzp_test_ keys in RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");
    cached = new RazorpayProvider({ keyId: keyId!, keySecret: secret! });
  } else {
    if (process.env.NODE_ENV === "production") throw new Error("The payment simulator cannot run in production.");
    cached = new SimulatedProvider();
  }
  return cached;
}

export const webhookSecret = (): string => {
  const s = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!s) throw new Error("RAZORPAY_WEBHOOK_SECRET is not set");
  return s;
};

export type { PaymentProvider } from "./types";
export { PaymentProviderError } from "./types";
