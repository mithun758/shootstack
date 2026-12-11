import { describe, expect, it } from "vitest";
import { amountMatches, creatorOutstanding, fundingProgress, isChargeable, requiredPayments } from "@/lib/domain/payments";
import { DEPOSIT_IS_REVENUE, DepositError, keptShare, refundablePaise, settledDepositStatus } from "@/lib/domain/deposit";

describe("requiredPayments", () => {
  it("agency pays the rental, the creator always pays the deposit", () => {
    expect(requiredPayments({ fundingMode: "AGENCY", rentalPaise: 450000, depositPaise: 2500000 })).toEqual([
      { kind: "RENTAL", payer: "AGENCY", amountPaise: 450000 },
      { kind: "DEPOSIT", payer: "CREATOR", amountPaise: 2500000 },
    ]);
  });
  it("in creator mode the creator pays both", () => {
    const r = requiredPayments({ fundingMode: "CREATOR", rentalPaise: 450000, depositPaise: 2500000 });
    expect(r.every((p) => p.payer === "CREATOR")).toBe(true);
  });
  it("leaves out anything that is zero", () => {
    expect(requiredPayments({ fundingMode: "AGENCY", rentalPaise: 0, depositPaise: 100000 }).map((r) => r.kind)).toEqual(["DEPOSIT"]);
    expect(requiredPayments({ fundingMode: "AGENCY", rentalPaise: 0, depositPaise: 0 })).toEqual([]);
  });
});

describe("fundingProgress", () => {
  const req = requiredPayments({ fundingMode: "AGENCY", rentalPaise: 450000, depositPaise: 2500000 });
  it("is not funded until both are PAID", () => {
    expect(fundingProgress(req, []).fullyFunded).toBe(false);
    const half = fundingProgress(req, [{ kind: "RENTAL", status: "PAID", amountPaise: 450000 }]);
    expect(half).toMatchObject({ fullyFunded: false });
    expect(half.outstanding.map((o) => o.kind)).toEqual(["DEPOSIT"]);
    expect(half.paid.map((o) => o.kind)).toEqual(["RENTAL"]);
  });
  it("is funded when both are PAID, in either order", () => {
    expect(fundingProgress(req, [{ kind: "DEPOSIT", status: "PAID", amountPaise: 2500000 }, { kind: "RENTAL", status: "PAID", amountPaise: 450000 }]).fullyFunded).toBe(true);
  });
  it("ignores unpaid, failed and refunded rows", () => {
    for (const status of ["CREATED", "FAILED", "REFUNDED"] as const)
      expect(fundingProgress(req, [{ kind: "RENTAL", status, amountPaise: 450000 }, { kind: "DEPOSIT", status, amountPaise: 2500000 }]).fullyFunded).toBe(false);
  });
  it("does not accept a PAID row for the wrong amount", () => {
    expect(fundingProgress(req, [{ kind: "RENTAL", status: "PAID", amountPaise: 449999 }, { kind: "DEPOSIT", status: "PAID", amountPaise: 2500000 }]).fullyFunded).toBe(false);
  });
  it("never counts an empty requirement as funded", () => expect(fundingProgress([], []).fullyFunded).toBe(false));
  it("lists only what the creator still owes", () => {
    expect(creatorOutstanding(fundingProgress(req, [])).map((r) => r.kind)).toEqual(["DEPOSIT"]);
  });
});

describe("amount checks", () => {
  it("accepts only an exact match", () => {
    expect(amountMatches(450000, 450000)).toBe(true);
    expect(amountMatches(450000, 449900)).toBe(false);
    expect(amountMatches(450000, 450001)).toBe(false);
    expect(amountMatches(450000, 4500.5)).toBe(false);
  });
  it("applies the provider's ₹1 minimum", () => {
    expect(isChargeable(100)).toBe(true);
    expect(isChargeable(99)).toBe(false);
    expect(isChargeable(1000.5)).toBe(false);
  });
});

describe("settled deposit", () => {
  it("is RELEASED with nothing deducted", () => expect(settledDepositStatus(2500000, 0)).toBe("RELEASED"));
  it("is PARTIALLY_DEDUCTED for part", () => expect(settledDepositStatus(2500000, 200000)).toBe("PARTIALLY_DEDUCTED"));
  it("is FULLY_DEDUCTED for all of it", () => expect(settledDepositStatus(2500000, 2500000)).toBe("FULLY_DEDUCTED"));
  it("refuses a deduction above what is held", () => {
    expect(() => settledDepositStatus(100, 101)).toThrow(DepositError);
    expect(() => refundablePaise(100, 101)).toThrow("A deduction cannot be more than the deposit held.");
  });
  it("refuses fractions and negatives", () => {
    expect(() => settledDepositStatus(100.5, 0)).toThrow(DepositError);
    expect(() => settledDepositStatus(100, -1)).toThrow(DepositError);
  });
  it("works out the refund and the ring share", () => {
    expect(refundablePaise(2500000, 200000)).toBe(2300000);
    expect(refundablePaise(2500000, 0)).toBe(2500000);
    expect(keptShare(2500000, 200000)).toBeCloseTo(0.92);
    expect(keptShare(0, 0)).toBe(0);
  });
  it("is never revenue", () => expect(DEPOSIT_IS_REVENUE).toBe(false));
});
