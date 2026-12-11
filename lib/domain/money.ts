/** Money is integer paise everywhere. Format only at the UI edge. */
export type Paise = number;

export function rupeesToPaise(rupees: number): Paise {
  return Math.round(rupees * 100);
}

export function assertPaise(value: number): Paise {
  if (!Number.isInteger(value)) throw new Error("Money must be whole paise");
  return value;
}

/** ₹1,25,000 (Indian grouping). Paise shown only when non-zero. */
export function formatInr(paise: Paise): string {
  assertPaise(paise);
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const grouped = new Intl.NumberFormat("en-IN").format(whole);
  const tail = frac === 0 ? "" : "." + String(frac).padStart(2, "0");
  return `${negative ? "-" : ""}₹${grouped}${tail}`;
}

/** Percent of an amount, rounded half up to the nearest whole rupee. */
export function percentOfRoundedToRupee(amountPaise: Paise, pct: number): Paise {
  const rupees = (amountPaise * pct) / 10000;
  return Math.floor(rupees + 0.5) * 100;
}
