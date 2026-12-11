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
