import { randomBytes } from "node:crypto";
import type { PaymentLinkInput, PaymentProvider } from "./types";

const id = (prefix: string) => `${prefix}_${randomBytes(7).toString("hex")}`;

/**
 * Stands in for Razorpay in development and tests. It makes no network calls. Payments are "made" on a
 * local test page that posts a correctly signed webhook to our own endpoint, so the real
 * verification, idempotency and funding code all run.
 */
export class SimulatedProvider implements PaymentProvider {
  readonly name = "simulated" as const;

  async createPaymentLink(i: PaymentLinkInput) {
    const linkId = id("sim_plink");
    return { id: linkId, shortUrl: `${new URL(i.callbackUrl).origin}/pay/simulate/${linkId}` };
  }
  async cancelPaymentLink() {}
  async createOrder() { return { id: id("sim_order") }; }
  async refund() { return { id: id("sim_rfnd") }; }
  checkoutConfig() { return { mode: "simulated" as const, keyId: null }; }
}
