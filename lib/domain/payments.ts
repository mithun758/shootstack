import type { Paise } from "./money";

export type Payer = "AGENCY" | "CREATOR";
export type PaymentKind = "RENTAL" | "DEPOSIT";
export type FundingMode = "AGENCY" | "CREATOR";
export type PaymentStatus = "CREATED" | "PAID" | "FAILED" | "REFUNDED";

export interface RequiredPayment { kind: PaymentKind; payer: Payer; amountPaise: Paise }

/**
 * What has to be paid, and by whom, before a booking is FUNDED.
 * The rental is paid by the agency when the creator routes it there, otherwise by the creator.
 * The deposit is always the creator's, so the agency never carries the renter's security deposit.
 */
export function requiredPayments(input: { fundingMode: FundingMode; rentalPaise: Paise; depositPaise: Paise }): RequiredPayment[] {
  const out: RequiredPayment[] = [];
  if (input.rentalPaise > 0) out.push({ kind: "RENTAL", payer: input.fundingMode === "AGENCY" ? "AGENCY" : "CREATOR", amountPaise: input.rentalPaise });
  if (input.depositPaise > 0) out.push({ kind: "DEPOSIT", payer: "CREATOR", amountPaise: input.depositPaise });
  return out;
}

export interface PaymentRow { kind: PaymentKind; status: PaymentStatus; amountPaise: Paise }

export interface Funding {
  paid: RequiredPayment[];
  outstanding: RequiredPayment[];
  /** Every required payment is PAID for exactly the required amount. */
  fullyFunded: boolean;
}

/** A required payment counts only if a PAID row of the same kind carries exactly that amount. */
export function fundingProgress(required: RequiredPayment[], payments: PaymentRow[]): Funding {
  const paid: RequiredPayment[] = [], outstanding: RequiredPayment[] = [];
  for (const r of required) {
    const ok = payments.some((p) => p.kind === r.kind && p.status === "PAID" && p.amountPaise === r.amountPaise);
    (ok ? paid : outstanding).push(r);
  }
  return { paid, outstanding, fullyFunded: required.length > 0 && outstanding.length === 0 };
}

/** What a creator still has to pay themselves (never the agency's rental). */
export const creatorOutstanding = (f: Funding): RequiredPayment[] => f.outstanding.filter((r) => r.payer === "CREATOR");

/** The amount a provider reports as paid must equal what we asked for. A mismatch is never accepted silently. */
export const amountMatches = (expectedPaise: Paise, paidPaise: Paise): boolean => Number.isInteger(paidPaise) && paidPaise === expectedPaise;

/** Razorpay will not take less than ₹1. */
export const MIN_CHARGE_PAISE = 100;
export const isChargeable = (amountPaise: Paise): boolean => Number.isInteger(amountPaise) && amountPaise >= MIN_CHARGE_PAISE;
