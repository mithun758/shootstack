import { describe, expect, it, vi } from "vitest";
import { RazorpayProvider } from "@/lib/services/payments/razorpay";
import { SimulatedProvider } from "@/lib/services/payments/simulated";
import { PaymentProviderError } from "@/lib/services/payments/types";
import { signBody, verifyCheckoutSignature, verifySignature } from "@/lib/services/payments/signature";
import { normaliseEvent } from "@/lib/services/payments/webhook-events";

const mockFetch = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const mk = (f: typeof fetch) => new RazorpayProvider({ keyId: "rzp_test_abcdef123", keySecret: "secretsecret", fetchImpl: f, now: () => 1_800_000_000_000 });

describe("RazorpayProvider", () => {
  it("refuses anything that is not a test key", () => {
    expect(() => new RazorpayProvider({ keyId: "rzp_live_abcdef123", keySecret: "s3cretvalue" })).toThrow("Razorpay must run in test mode");
    expect(() => new RazorpayProvider({ keyId: "abc", keySecret: "s3cretvalue" })).toThrow();
    expect(() => new RazorpayProvider({ keyId: "rzp_test_abcdef123", keySecret: "" })).toThrow();
  });

  it("creates a payment link in paise with basic auth and our own delivery", async () => {
    const f = mockFetch(200, { id: "plink_123", short_url: "https://rzp.io/i/abc" });
    const r = await mk(f as never).createPaymentLink({ amountPaise: 450000, referenceId: "SS-ABCDE-RENTAL", description: "Product shoot", callbackUrl: "https://app.test/pay/tok?paid=1", customer: { name: "Agency" } });
    expect(r).toEqual({ id: "plink_123", shortUrl: "https://rzp.io/i/abc" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.razorpay.com/v1/payment_links");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("rzp_test_abcdef123:secretsecret").toString("base64")}`);
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ amount: 450000, currency: "INR", accept_partial: false, reference_id: "SS-ABCDE-RENTAL", notify: { sms: false, email: false }, reminder_enable: false, callback_method: "get", expire_by: 1_800_000_000 + 14 * 86_400 });
  });

  it("clamps the reference to 40 characters and the expiry to at least 20 minutes", async () => {
    const f = mockFetch(200, { id: "plink_1", short_url: "u" });
    await mk(f as never).createPaymentLink({ amountPaise: 100, referenceId: "x".repeat(60), description: "d", callbackUrl: "https://a.test/x", expiresInSeconds: 60 });
    const body = JSON.parse(((f.mock.calls[0] as unknown) as [string, RequestInit])[1].body as string);
    expect(body.reference_id).toHaveLength(40);
    expect(body.expire_by).toBe(1_800_000_000 + 20 * 60);
  });

  it("creates an order and a refund", async () => {
    const f = mockFetch(200, { id: "order_9" });
    expect(await mk(f as never).createOrder({ amountPaise: 2500000, receipt: "SS-ABCDE" })).toEqual({ id: "order_9" });
    expect(JSON.parse(((f.mock.calls[0] as unknown) as [string, RequestInit])[1].body as string)).toMatchObject({ amount: 2500000, currency: "INR", receipt: "SS-ABCDE" });
    const g = mockFetch(200, { id: "rfnd_1" });
    expect(await mk(g as never).refund({ providerPaymentId: "pay_1", amountPaise: 2300000, idempotencyKey: "dep-SS-ABCDE" })).toEqual({ id: "rfnd_1" });
    expect((g.mock.calls[0] as unknown as [string])[0]).toBe("https://api.razorpay.com/v1/payments/pay_1/refund");
  });

  it("surfaces only the provider's description on failure, never the request", async () => {
    const f = mockFetch(400, { error: { description: "The amount must be at least INR 1.00" } });
    const err = await mk(f as never).createOrder({ amountPaise: 50, receipt: "r" }).catch((e) => e);
    expect(err).toBeInstanceOf(PaymentProviderError);
    expect(err.message).toBe("The amount must be at least INR 1.00");
    expect(err.status).toBe(400);
    expect(JSON.stringify(err)).not.toContain("secretsecret");
  });

  it("turns a network failure into a plain message", async () => {
    const f = vi.fn(async () => { throw new Error("ECONNRESET secretsecret"); });
    const err = await mk(f as never).createOrder({ amountPaise: 100, receipt: "r" }).catch((e) => e);
    expect(err.message).toBe("We could not reach the payment provider. Please try again.");
  });

  it("exposes the public key id only", () => {
    expect(mk(mockFetch(200, {}) as never).checkoutConfig()).toEqual({ mode: "razorpay", keyId: "rzp_test_abcdef123" });
  });
});

describe("SimulatedProvider", () => {
  it("makes local links and unique ids without network", async () => {
    const p = new SimulatedProvider();
    const a = await p.createPaymentLink({ amountPaise: 100, referenceId: "r", description: "d", callbackUrl: "http://localhost:3100/pay/tok" });
    expect(a.id).toMatch(/^sim_plink_/);
    expect(a.shortUrl).toBe(`http://localhost:3100/pay/simulate/${a.id}`);
    expect((await p.createOrder()).id).not.toBe((await p.createOrder()).id);
    expect(p.checkoutConfig()).toEqual({ mode: "simulated", keyId: null });
  });
});

describe("signatures", () => {
  const body = JSON.stringify({ event: "payment_link.paid" });
  it("accepts the correct signature", () => expect(verifySignature(body, signBody(body, "whsec"), "whsec")).toBe(true));
  it("rejects a tampered body, wrong secret, and malformed or missing signatures", () => {
    const sig = signBody(body, "whsec");
    expect(verifySignature(body + " ", sig, "whsec")).toBe(false);
    expect(verifySignature(body, sig, "other")).toBe(false);
    for (const bad of [null, undefined, "", "abc", "z".repeat(64), sig.slice(0, 62)]) expect(verifySignature(body, bad as never, "whsec")).toBe(false);
    expect(verifySignature(body, sig, "")).toBe(false);
  });
  it("verifies the checkout callback as order_id|payment_id", () => {
    const sig = signBody("order_1|pay_1", "keysecret");
    expect(verifyCheckoutSignature("order_1", "pay_1", sig, "keysecret")).toBe(true);
    expect(verifyCheckoutSignature("order_1", "pay_2", sig, "keysecret")).toBe(false);
  });
});

describe("normaliseEvent", () => {
  it("reads a paid payment link", () => {
    expect(normaliseEvent({ event: "payment_link.paid", payload: { payment_link: { entity: { id: "plink_1", amount_paid: 450000 } }, payment: { entity: { id: "pay_1", amount: 450000 } } } }))
      .toEqual({ type: "paid", groupRef: "plink_1", paidPaise: 450000, providerPaymentId: "pay_1" });
  });
  it("reads a paid order, and payment.captured as a fallback", () => {
    expect(normaliseEvent({ event: "order.paid", payload: { order: { entity: { id: "order_1", amount_paid: 100 } }, payment: { entity: { id: "pay_1" } } } })).toMatchObject({ type: "paid", groupRef: "order_1", paidPaise: 100 });
    expect(normaliseEvent({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: "order_1", amount: 100 } } } })).toMatchObject({ type: "paid", groupRef: "order_1", paidPaise: 100 });
  });
  it("reads an expired or cancelled link as closed", () => {
    expect(normaliseEvent({ event: "payment_link.expired", payload: { payment_link: { entity: { id: "plink_1" } } } })).toEqual({ type: "closed", groupRef: "plink_1", reason: "expired" });
    expect(normaliseEvent({ event: "payment_link.cancelled", payload: { payment_link: { entity: { id: "plink_1" } } } })).toMatchObject({ reason: "cancelled" });
  });
  it("ignores events we do not act on, and flags malformed ones", () => {
    expect(normaliseEvent({ event: "payment.failed", payload: {} })).toEqual({ type: "ignored", event: "payment.failed" });
    expect(normaliseEvent({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1" } } } })).toMatchObject({ type: "ignored" });
    expect(normaliseEvent({ nope: true })).toEqual({ type: "invalid" });
    expect(normaliseEvent(null)).toEqual({ type: "invalid" });
    expect(normaliseEvent({ event: "payment_link.paid", payload: {} })).toEqual({ type: "invalid" });
  });
});
