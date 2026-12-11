import { describe, expect, it } from "vitest";
import { checkAvailability, isValidRange, periodsOverlap, reservationPeriod, type Period } from "@/lib/domain/availability";

const at = (s: string) => new Date(`2026-12-${s}:00Z`);
const BUFFER = 4;
// Existing booking: pickup 10th 09:00, return 12th 09:00, so reserved until 12th 13:00 (4 h buffer after return).
const existing: Period = reservationPeriod(at("10T09:00"), at("12T09:00"), BUFFER);
const check = (pickup: string, ret: string, extra: Partial<Parameters<typeof checkAvailability>[0]> = {}) =>
  checkAvailability({ itemStatus: "AVAILABLE", pickupAt: at(pickup), returnAt: at(ret), bufferHours: BUFFER, reservations: [existing], ...extra });

describe("reservationPeriod", () => {
  it("adds the buffer after the return only", () => {
    expect(existing.start).toEqual(at("10T09:00"));
    expect(existing.end).toEqual(at("12T13:00"));
  });
});

describe("buffer boundaries", () => {
  it("allows a pickup exactly when the previous buffer ends", () => expect(check("12T13:00", "14T09:00").available).toBe(true));
  it("rejects a pickup one minute before the buffer ends", () => {
    const r = check("12T12:59", "14T09:00");
    expect(r).toMatchObject({ available: false, reason: "OVERLAP" });
  });
  it("rejects a pickup right after the return, inside the buffer", () => expect(check("12T10:00", "14T09:00").available).toBe(false));
  it("has no buffer before pickup, but the new buffer must clear the next pickup", () => {
    // New return 10th 05:00 + 4 h buffer = 09:00, which touches the existing pickup at 09:00: allowed.
    expect(check("08T09:00", "10T05:00").available).toBe(true);
    // One minute later, the new buffer runs into the existing pickup.
    expect(check("08T09:00", "10T05:01").available).toBe(false);
  });
  it("rejects a booking fully inside an existing one", () => expect(check("11T00:00", "11T06:00").available).toBe(false));
  it("rejects a booking that wraps an existing one", () => expect(check("09T00:00", "13T00:00").available).toBe(false));
  it("allows dates well clear on either side", () => {
    expect(check("01T09:00", "03T09:00").available).toBe(true);
    expect(check("20T09:00", "22T09:00").available).toBe(true);
  });
});

describe("back-to-back bookings", () => {
  it("allows a chain where each pickup follows the previous buffer", () => {
    const first = reservationPeriod(at("01T09:00"), at("02T09:00"), BUFFER);
    const second = reservationPeriod(at("02T13:00"), at("03T09:00"), BUFFER);
    expect(periodsOverlap(first, second)).toBe(false);
  });
  it("checks against every reservation, not just the first", () => {
    const r = check("20T09:00", "22T09:00", { reservations: [existing, reservationPeriod(at("21T09:00"), at("21T12:00"), BUFFER)] });
    expect(r).toMatchObject({ available: false, reason: "OVERLAP" });
  });
  it("reports which reservation conflicts", () => {
    const r = check("11T00:00", "11T06:00");
    expect(r).toMatchObject({ conflict: existing });
  });
});

describe("repairs and status", () => {
  it("blocks items under repair even with no reservations", () =>
    expect(check("01T09:00", "02T09:00", { itemStatus: "UNDER_REPAIR", reservations: [] })).toEqual({ available: false, reason: "UNDER_REPAIR" }));
  it("blocks retired items", () =>
    expect(check("01T09:00", "02T09:00", { itemStatus: "RETIRED", reservations: [] })).toEqual({ available: false, reason: "RETIRED" }));
  it("reports repair before overlap", () =>
    expect(check("11T00:00", "11T06:00", { itemStatus: "UNDER_REPAIR" })).toMatchObject({ reason: "UNDER_REPAIR" }));
});

describe("range validation", () => {
  it("rejects a return on or before the pickup", () => {
    expect(isValidRange(at("10T09:00"), at("10T09:00"))).toBe(false);
    expect(isValidRange(at("10T09:00"), at("09T09:00"))).toBe(false);
    expect(check("10T09:00", "10T09:00", { reservations: [] })).toEqual({ available: false, reason: "INVALID_RANGE" });
  });
  it("rejects invalid dates", () => expect(isValidRange(new Date("nope"), at("10T09:00"))).toBe(false));
  it("accepts a one minute rental", () => expect(isValidRange(at("10T09:00"), at("10T09:01"))).toBe(true));
});

describe("buffer length", () => {
  it("honours a zero buffer", () => {
    const e = reservationPeriod(at("10T09:00"), at("12T09:00"), 0);
    expect(checkAvailability({ itemStatus: "AVAILABLE", pickupAt: at("12T09:00"), returnAt: at("13T09:00"), bufferHours: 0, reservations: [e] }).available).toBe(true);
  });
  it("honours a longer per-house buffer", () => {
    const e = reservationPeriod(at("10T09:00"), at("12T09:00"), 24);
    expect(checkAvailability({ itemStatus: "AVAILABLE", pickupAt: at("13T08:00"), returnAt: at("14T09:00"), bufferHours: 24, reservations: [e] }).available).toBe(false);
    expect(checkAvailability({ itemStatus: "AVAILABLE", pickupAt: at("13T09:00"), returnAt: at("14T09:00"), bufferHours: 24, reservations: [e] }).available).toBe(true);
  });
});
