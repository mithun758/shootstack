import { describe, expect, it } from "vitest";
import { nextHint, rentalBarState, STEP_ACTION, stepIndexOf, stepsReached, TRACKER_STEPS } from "@/lib/domain/tracker";

describe("tracker", () => {
  it("counts the steps reached for every status", () => {
    expect([ "DRAFT", "PENDING_APPROVAL", "APPROVED", "FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED" ].map((s) => stepsReached(s))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it("a rejected or cancelled booking stops where it got to", () => {
    expect(stepsReached("REJECTED", 1)).toBe(1);
    expect(stepsReached("CANCELLED", 3)).toBe(3);
  });
  it("maps each audit action to its step", () => {
    expect(STEP_ACTION.map(stepIndexOf)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(stepIndexOf("booking.cancel")).toBe(-1);
    expect(TRACKER_STEPS).toHaveLength(STEP_ACTION.length);
  });
  it("says what is next without blame", () => {
    expect(nextHint("PENDING_APPROVAL", { houseName: "Frame & Flare" })).toBe("Waiting for Frame & Flare to approve.");
    expect(nextHint("PICKED_UP", { houseName: "H", returnAt: new Date("2026-12-16T04:30:00Z") })).toBe("Return it by 16 Dec 2026, 10:00 am.");
    for (const s of ["DRAFT", "PENDING_APPROVAL", "APPROVED", "FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION", "SETTLED", "REJECTED", "CANCELLED"]) expect(nextHint(s, { houseName: "H" })).not.toMatch(/you (failed|should have)/i);
  });
});

describe("Now Shooting bar colour", () => {
  const due = new Date("2026-12-16T12:30:00Z"); // 6:00 pm IST on the 16th
  it("is sky while there is time", () => expect(rentalBarState(new Date("2026-12-15T10:00:00Z"), due)).toBe("ontime"));
  it("turns amber from the start of the due day (India), until the due time", () => {
    expect(rentalBarState(new Date("2026-12-15T18:29:00Z"), due)).toBe("ontime"); // 11:59 pm IST on the 15th
    expect(rentalBarState(new Date("2026-12-15T18:30:00Z"), due)).toBe("due");   // midnight IST
    expect(rentalBarState(new Date("2026-12-16T12:30:00Z"), due)).toBe("due");   // exactly due
  });
  it("turns coral the moment it is past due", () => {
    expect(rentalBarState(new Date("2026-12-16T12:30:01Z"), due)).toBe("overdue");
    expect(rentalBarState(new Date("2026-12-20T00:00:00Z"), due)).toBe("overdue");
  });
});
