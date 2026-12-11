import { percentOfRoundedToRupee, type Paise } from "./money";

export type DepositRule =
  | { type: "FIXED"; amount: Paise }
  | { type: "PERCENT_OF_VALUE"; amount: number }; // whole percent, 1 to 100

/** FIXED is the amount. PERCENT_OF_VALUE rounds half up to the nearest whole rupee. */
export function itemDepositPaise(rule: DepositRule, valuePaise: Paise): Paise {
  if (rule.type === "FIXED") return rule.amount;
  return percentOfRoundedToRupee(valuePaise, rule.amount);
}

export function bookingDepositPaise(lines: { rule: DepositRule; valuePaise: Paise }[]): Paise {
  return lines.reduce((sum, l) => sum + itemDepositPaise(l.rule, l.valuePaise), 0);
}

/** Dedicated checks for the rule itself, used by forms and server actions. */
export function validateDepositRule(rule: DepositRule): string | null {
  if (!Number.isInteger(rule.amount) || rule.amount < 0) return "Enter a whole amount";
  if (rule.type === "PERCENT_OF_VALUE" && (rule.amount < 1 || rule.amount > 100)) return "Choose a percentage from 1 to 100";
  return null;
}

export type DepositStatus = "HELD" | "RELEASED" | "PARTIALLY_DEDUCTED" | "FULLY_DEDUCTED";

export class DepositError extends Error {
  constructor(message: string) { super(message); this.name = "DepositError"; }
}

/** Status once a deposit is settled. Zero deducted means the whole deposit goes back. */
export function settledDepositStatus(heldPaise: number, deductedPaise: number): Exclude<DepositStatus, "HELD"> {
  if (!Number.isInteger(heldPaise) || !Number.isInteger(deductedPaise) || heldPaise < 0 || deductedPaise < 0) throw new DepositError("Deposit amounts must be whole paise.");
  if (deductedPaise > heldPaise) throw new DepositError("A deduction cannot be more than the deposit held.");
  if (deductedPaise === 0) return "RELEASED";
  return deductedPaise === heldPaise ? "FULLY_DEDUCTED" : "PARTIALLY_DEDUCTED";
}

/** What goes back to the creator once the deduction is taken. */
export function refundablePaise(heldPaise: number, deductedPaise: number): number {
  settledDepositStatus(heldPaise, deductedPaise); // validates
  return heldPaise - deductedPaise;
}

/** Share of the deposit that is still the creator's, 0 to 1, for the ring. */
export function keptShare(heldPaise: number, deductedPaise: number): number {
  return heldPaise === 0 ? 0 : (heldPaise - deductedPaise) / heldPaise;
}

/** Deposits are the renter's money in trust. They never count as revenue and are never taxed. */
export const DEPOSIT_IS_REVENUE = false as const;
