import { PaymentProviderError, type PaymentLinkInput, type PaymentProvider } from "./types";

export interface RazorpayConfig { keyId: string; keySecret: string; baseUrl?: string; fetchImpl?: typeof fetch; now?: () => number }

/**
 * Razorpay over its REST API (no SDK, so no extra dependency). Test mode only:
 * the constructor refuses any key that is not a rzp_test_ key.
 */
export class RazorpayProvider implements PaymentProvider {
  readonly name = "razorpay" as const;
  private base: string;
  private f: typeof fetch;
  private now: () => number;

  constructor(private cfg: RazorpayConfig) {
    if (!cfg.keyId.startsWith("rzp_test_")) throw new Error("Razorpay must run in test mode. Use a rzp_test_ key.");
    if (!cfg.keySecret) throw new Error("Razorpay key secret is missing.");
    this.base = cfg.baseUrl ?? "https://api.razorpay.com/v1";
    this.f = cfg.fetchImpl ?? fetch;
    this.now = cfg.now ?? Date.now;
  }

  private async call<T>(path: string, body?: unknown): Promise<T> {
    const res = await this.f(`${this.base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`${this.cfg.keyId}:${this.cfg.keySecret}`).toString("base64")}` },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    }).catch(() => { throw new PaymentProviderError("We could not reach the payment provider. Please try again."); });
    const json = (await res.json().catch(() => ({}))) as { error?: { description?: string } } & Record<string, unknown>;
    if (!res.ok) {
      // The provider's own description, never the request (which carries amounts and contact details).
      throw new PaymentProviderError(json.error?.description ?? "The payment provider could not process that.", res.status);
    }
    return json as T;
  }

  async createPaymentLink(i: PaymentLinkInput) {
    const expiry = Math.max(i.expiresInSeconds ?? 14 * 86_400, 20 * 60); // Razorpay needs at least 15 minutes ahead
    const r = await this.call<{ id: string; short_url: string }>("/payment_links", {
      amount: i.amountPaise, currency: "INR", accept_partial: false,
      reference_id: i.referenceId.slice(0, 40), description: i.description.slice(0, 2048),
      ...(i.customer ? { customer: i.customer } : {}),
      notify: { sms: false, email: false }, reminder_enable: false, // we deliver our own link
      callback_url: i.callbackUrl, callback_method: "get",
      expire_by: Math.floor(this.now() / 1000) + expiry,
      ...(i.notes ? { notes: i.notes } : {}),
    });
    return { id: r.id, shortUrl: r.short_url };
  }

  async cancelPaymentLink(id: string) { await this.call(`/payment_links/${encodeURIComponent(id)}/cancel`); }

  async createOrder(i: { amountPaise: number; receipt: string; notes?: Record<string, string> }) {
    const r = await this.call<{ id: string }>("/orders", { amount: i.amountPaise, currency: "INR", receipt: i.receipt.slice(0, 40), ...(i.notes ? { notes: i.notes } : {}) });
    return { id: r.id };
  }

  async refund(i: { providerPaymentId: string; amountPaise: number; idempotencyKey: string; notes?: Record<string, string> }) {
    const r = await this.call<{ id: string }>(`/payments/${encodeURIComponent(i.providerPaymentId)}/refund`, { amount: i.amountPaise, speed: "normal", receipt: i.idempotencyKey.slice(0, 40), ...(i.notes ? { notes: i.notes } : {}) });
    return { id: r.id };
  }

  checkoutConfig() { return { mode: "razorpay" as const, keyId: this.cfg.keyId }; }
}
