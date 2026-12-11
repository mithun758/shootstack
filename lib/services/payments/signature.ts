import { createHmac, timingSafeEqual } from "node:crypto";

/** HMAC SHA256, hex. Razorpay signs the exact raw request body with the webhook secret. */
export const signBody = (rawBody: string, secret: string): string => createHmac("sha256", secret).update(rawBody).digest("hex");

/** Constant-time comparison. A missing, malformed or wrong signature is simply false. */
export function verifySignature(rawBody: string, signature: string | null | undefined, secret: string): boolean {
  if (!signature || !secret || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const a = Buffer.from(signBody(rawBody, secret), "hex");
  const b = Buffer.from(signature, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checkout success callback: HMAC of "order_id|payment_id" with the key secret. */
export const verifyCheckoutSignature = (orderId: string, paymentId: string, signature: string, keySecret: string): boolean =>
  verifySignature(`${orderId}|${paymentId}`, signature, keySecret);
