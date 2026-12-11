import { describe, expect, it } from "vitest";
import { formatInr, percentOfRoundedToRupee, rupeesToPaise } from "@/lib/domain/money";

describe("formatInr", () => {
  it("uses Indian grouping", () => {
    expect(formatInr(12500000)).toBe("₹1,25,000");
    expect(formatInr(0)).toBe("₹0");
    expect(formatInr(99900)).toBe("₹999");
  });
  it("shows paise only when present", () => {
    expect(formatInr(125050)).toBe("₹1,250.50");
    expect(formatInr(5)).toBe("₹0.05");
  });
  it("handles negatives", () => expect(formatInr(-200000)).toBe("-₹2,000"));
  it("rejects floats", () => expect(() => formatInr(10.5)).toThrow());
});

describe("percentOfRoundedToRupee", () => {
  it("rounds half up to whole rupees", () => {
    // 10% of ₹1,005 = ₹100.50 -> ₹101
    expect(percentOfRoundedToRupee(100500, 10)).toBe(10100);
    // 10% of ₹1,004 = ₹100.40 -> ₹100
    expect(percentOfRoundedToRupee(100400, 10)).toBe(10000);
  });
  it("returns exact amounts unchanged", () => expect(percentOfRoundedToRupee(20000000, 25)).toBe(5000000));
});

describe("rupeesToPaise", () => {
  it("avoids float drift", () => expect(rupeesToPaise(19.99)).toBe(1999));
});
