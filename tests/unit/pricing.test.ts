import { describe, expect, it } from "vitest";
import { bookingWindow, kitSummary, lineRentalPaise, rentalDays } from "@/lib/domain/pricing";
import { suggestKit } from "@/lib/domain/kit";
import { bookingEligibility } from "@/lib/domain/eligibility";
import { relativeWithClock } from "@/lib/domain/time";

const now = new Date("2026-12-11T06:00:00Z"); // 11 Dec, 11:30 am IST

describe("rentalDays", () => {
  it("counts started 24 hour blocks, minimum one", () => {
    const p = new Date("2026-12-12T04:30:00Z");
    expect(rentalDays(p, new Date("2026-12-14T04:30:00Z"))).toBe(2);
    expect(rentalDays(p, new Date("2026-12-14T04:31:00Z"))).toBe(3);
    expect(rentalDays(p, new Date("2026-12-12T09:00:00Z"))).toBe(1);
  });
});

describe("kitSummary", () => {
  const lines = [{ dayRatePaise: 650000, depositPaise: 9875000 }, { dayRatePaise: 280000, depositPaise: 5375000 }];
  it("shows deposit but no rental or total until dates are chosen", () => {
    expect(kitSummary(lines, null)).toEqual({ rentalPaise: null, depositPaise: 15250000, totalPaise: null });
  });
  it("totals rental and deposit once there are dates", () => {
    expect(kitSummary(lines, 3)).toEqual({ rentalPaise: 2790000, depositPaise: 15250000, totalPaise: 18040000 });
  });
  it("handles an empty kit", () => expect(kitSummary([], 2)).toEqual({ rentalPaise: 0, depositPaise: 0, totalPaise: 0 }));
  it("multiplies a line by its days", () => expect(lineRentalPaise(150000, 4)).toBe(600000));
});

describe("bookingWindow", () => {
  it("makes 10:00 IST pickup and return", () => {
    const r = bookingWindow("2026-12-12", "2026-12-14", now);
    expect(r).toMatchObject({ ok: true, days: 2 });
    if (r.ok) { expect(r.pickupAt.toISOString()).toBe("2026-12-12T04:30:00.000Z"); expect(r.returnAt.toISOString()).toBe("2026-12-14T04:30:00.000Z"); }
  });
  it("requires the return date after the pickup date", () => {
    expect(bookingWindow("2026-12-12", "2026-12-12", now)).toEqual({ ok: false, message: "The return date needs to be after the pickup date." });
    expect(bookingWindow("2026-12-14", "2026-12-12", now).ok).toBe(false);
  });
  it("allows pickup today but not in the past (IST)", () => {
    expect(bookingWindow("2026-12-11", "2026-12-12", now).ok).toBe(true);
    expect(bookingWindow("2026-12-10", "2026-12-12", now)).toEqual({ ok: false, message: "The pickup date cannot be in the past." });
  });
  it("uses the IST date near midnight UTC", () => {
    // 19:00 UTC on 10 Dec is already 11 Dec in India, so the 10th is in the past.
    expect(bookingWindow("2026-12-10", "2026-12-12", new Date("2026-12-10T19:00:00Z")).ok).toBe(false);
  });
  it("rejects malformed dates", () => {
    expect(bookingWindow("", "2026-12-12", now).ok).toBe(false);
    expect(bookingWindow("2026-13-45", "2026-12-12", now).ok).toBe(false);
  });
});

describe("suggestKit", () => {
  const items = [
    { id: "l2", category: "LENS", name: "Sony 35mm", status: "AVAILABLE" },
    { id: "l1", category: "LENS", name: "Sigma 85mm", status: "AVAILABLE" },
    { id: "l3", category: "LENS", name: "Broken lens", status: "UNDER_REPAIR" },
    { id: "c1", category: "CAMERA", name: "FX3", status: "AVAILABLE" },
  ];
  it("picks available items per category in a stable order", () => {
    expect(suggestKit([{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 2 }], items).pickedIds).toEqual(["c1", "l1", "l2"]);
  });
  it("skips items under repair and reports what is missing", () => {
    expect(suggestKit([{ category: "LENS", qty: 3 }], items)).toEqual({ pickedIds: ["l1", "l2"], missing: [{ category: "LENS", qty: 1 }] });
  });
  it("never picks the same item twice across lines", () => {
    expect(suggestKit([{ category: "LENS", qty: 1 }, { category: "LENS", qty: 1 }], items).pickedIds).toEqual(["l1", "l2"]);
  });
  it("reports an empty category", () => {
    expect(suggestKit([{ category: "AUDIO", qty: 2 }], items)).toEqual({ pickedIds: [], missing: [{ category: "AUDIO", qty: 2 }] });
  });
});

describe("bookingEligibility", () => {
  it("allows only ACTIVE KYC", () => {
    expect(bookingEligibility("ACTIVE")).toEqual({ ok: true });
    expect(bookingEligibility("PENDING").ok).toBe(false);
    expect(bookingEligibility("REJECTED").ok).toBe(false);
    expect(bookingEligibility(null).ok).toBe(false);
  });
  it("explains without blaming", () => {
    const r = bookingEligibility("PENDING");
    expect(!r.ok && r.message).toBe("Your account is under review. You can book once we have checked your ID.");
  });
});

describe("relativeWithClock", () => {
  const t = new Date("2026-12-11T12:30:00Z"); // 6:00 pm IST
  it("reads the future as In and the past as ago", () => {
    expect(relativeWithClock(t, new Date("2026-12-11T08:30:00Z"))).toBe("In 4h · 6:00 pm");
    expect(relativeWithClock(t, new Date("2026-12-11T15:30:00Z"))).toBe("3h ago · 6:00 pm");
    expect(relativeWithClock(t, new Date("2026-12-09T12:30:00Z"))).toBe("In 2d · 6:00 pm");
    expect(relativeWithClock(t, new Date("2026-12-11T12:00:00Z"))).toBe("In 30m · 6:00 pm");
  });
  it("calls anything under a minute just now, in either direction", () => {
    expect(relativeWithClock(t, new Date(t.getTime() - 20_000))).toBe("Just now · 6:00 pm");
    expect(relativeWithClock(t, new Date(t.getTime() + 20_000))).toBe("Just now · 6:00 pm");
  });
});
