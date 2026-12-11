/** Every payment call in the app goes through this interface. Razorpay is one adapter; UPI Reserve Pay can be another later. */
export interface PaymentLinkInput {
  amountPaise: number;
  /** Our booking code plus kind. Razorpay allows 40 characters. */
  referenceId: string;
  description: string;
  customer?: { name?: string; email?: string; contact?: string };
  /** Where the payer lands after paying. */
  callbackUrl: string;
  /** Seconds from now until the link expires. */
  expiresInSeconds?: number;
  notes?: Record<string, string>;
}

export interface PaymentProvider {
  readonly name: "razorpay" | "simulated";
  createPaymentLink(input: PaymentLinkInput): Promise<{ id: string; shortUrl: string }>;
  cancelPaymentLink(id: string): Promise<void>;
  createOrder(input: { amountPaise: number; receipt: string; notes?: Record<string, string> }): Promise<{ id: string }>;
  refund(input: { providerPaymentId: string; amountPaise: number; idempotencyKey: string; notes?: Record<string, string> }): Promise<{ id: string }>;
  /** What the browser needs to open checkout. Never includes a secret. */
  checkoutConfig(): { mode: "razorpay" | "simulated"; keyId: string | null };
}

export class PaymentProviderError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "PaymentProviderError";
  }
}
