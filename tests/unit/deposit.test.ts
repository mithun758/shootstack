import { describe, expect, it } from "vitest";
import { bookingDepositPaise, itemDepositPaise, validateDepositRule } from "@/lib/domain/deposit";

describe("itemDepositPaise", () => {
  it("returns the fixed amount", () => expect(itemDepositPaise({ type: "FIXED", amount: 500000 }, 9999900)).toBe(500000));
  it("takes a percentage of value", () => expect(itemDepositPaise({ type: "PERCENT_OF_VALUE", amount: 25 }, 39500000)).toBe(9875000));
  it("rounds half up to the whole rupee", () => {
    expect(itemDepositPaise({ type: "PERCENT_OF_VALUE", amount: 25 }, 40200)).toBe(10100); // 100.50 -> 101
    expect(itemDepositPaise({ type: "PERCENT_OF_VALUE", amount: 25 }, 40100)).toBe(10000); // 100.25 -> 100
  });
  it("handles 100 percent and tiny values", () => {
    expect(itemDepositPaise({ type: "PERCENT_OF_VALUE", amount: 100 }, 123400)).toBe(123400);
    expect(itemDepositPaise({ type: "PERCENT_OF_VALUE", amount: 1 }, 100)).toBe(0);
  });
});

describe("bookingDepositPaise", () => {
  it("sums every line", () => {
    expect(bookingDepositPaise([
      { rule: { type: "PERCENT_OF_VALUE", amount: 25 }, valuePaise: 39500000 },
      { rule: { type: "FIXED", amount: 1400000 }, valuePaise: 2800000 },
    ])).toBe(11275000);
  });
  it("is zero for an empty kit", () => expect(bookingDepositPaise([])).toBe(0));
});

describe("validateDepositRule", () => {
  it("accepts sensible rules", () => {
    expect(validateDepositRule({ type: "FIXED", amount: 0 })).toBeNull();
    expect(validateDepositRule({ type: "PERCENT_OF_VALUE", amount: 25 })).toBeNull();
  });
  it("rejects out of range percentages and non-integers", () => {
    expect(validateDepositRule({ type: "PERCENT_OF_VALUE", amount: 0 })).not.toBeNull();
    expect(validateDepositRule({ type: "PERCENT_OF_VALUE", amount: 101 })).not.toBeNull();
    expect(validateDepositRule({ type: "FIXED", amount: -1 })).not.toBeNull();
    expect(validateDepositRule({ type: "FIXED", amount: 10.5 })).not.toBeNull();
  });
});
