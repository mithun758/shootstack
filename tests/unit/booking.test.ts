import { describe, expect, it } from "vitest";
import { allowedEvents, canTransition, transition, TransitionError, type Actor, type BookingEvent, type BookingState, type BookingStatus } from "@/lib/domain/booking";

const creator: Actor = { role: "CREATOR", userId: "c1" };
const admin: Actor = { role: "HOUSE_ADMIN", userId: "a1", houseId: "h1" };
const b = (status: BookingStatus, extra: Partial<BookingState> = {}): BookingState => ({
  id: "b1", status, creatorId: "c1", houseId: "h1", pickupAt: new Date("2026-12-20T04:30:00Z"), returnAt: new Date("2026-12-22T04:30:00Z"), ...extra,
});
const fails = (fn: () => unknown, code: TransitionError["code"]) => {
  try { fn(); } catch (e) { expect(e).toBeInstanceOf(TransitionError); expect((e as TransitionError).code).toBe(code); return; }
  throw new Error("expected a TransitionError");
};

describe("happy path", () => {
  it("walks the whole life of a booking", () => {
    const steps: [BookingStatus, BookingEvent, Actor, BookingStatus][] = [
      ["DRAFT", "SUBMIT", creator, "PENDING_APPROVAL"],
      ["PENDING_APPROVAL", "APPROVE", admin, "APPROVED"],
      ["APPROVED", "FUND", { role: "SYSTEM" }, "FUNDED"],
      ["FUNDED", "PICK_UP", { role: "WAREHOUSE", userId: "w1", houseId: "h1" }, "PICKED_UP"],
      ["PICKED_UP", "RETURN", { role: "WAREHOUSE", userId: "w1", houseId: "h1" }, "RETURNED_PENDING_INSPECTION"],
      ["RETURNED_PENDING_INSPECTION", "INSPECT", admin, "INSPECTED"],
      ["INSPECTED", "SETTLE", admin, "SETTLED"],
    ];
    for (const [from, ev, actor, to] of steps) expect(transition(b(from), ev, actor).to).toBe(to);
  });
});

describe("illegal moves are rejected", () => {
  it("cannot skip a step", () => {
    fails(() => transition(b("DRAFT"), "APPROVE", admin), "ILLEGAL_MOVE");
    fails(() => transition(b("APPROVED"), "PICK_UP", { role: "WAREHOUSE", houseId: "h1" }), "ILLEGAL_MOVE");
    fails(() => transition(b("PENDING_APPROVAL"), "FUND", { role: "SYSTEM" }), "ILLEGAL_MOVE");
  });
  it("cannot move out of a terminal state", () => {
    for (const s of ["SETTLED", "REJECTED", "CANCELLED"] as const) for (const e of ["SUBMIT", "APPROVE", "CANCEL", "FUND"] as const) fails(() => transition(b(s), e, { role: "SYSTEM" }), "ILLEGAL_MOVE");
  });
  it("rejects only from PENDING_APPROVAL", () => {
    fails(() => transition(b("APPROVED"), "REJECT", admin, { reason: "x" }), "ILLEGAL_MOVE");
  });
  it("cannot be cancelled once picked up", () => {
    for (const s of ["PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"] as const) expect(canTransition(s, "CANCEL")).toBe(false);
    for (const s of ["DRAFT", "PENDING_APPROVAL", "APPROVED", "FUNDED"] as const) expect(canTransition(s, "CANCEL")).toBe(true);
  });
  it("gives a plain-language message", () => {
    try { transition(b("APPROVED"), "APPROVE", admin); } catch (e) { expect((e as Error).message).toBe("This booking is approved, so it cannot be approved now."); }
  });
});

describe("roles and ownership", () => {
  it("only the right role can act", () => {
    fails(() => transition(b("PENDING_APPROVAL"), "APPROVE", creator), "FORBIDDEN");
    fails(() => transition(b("DRAFT"), "SUBMIT", admin), "FORBIDDEN");
    fails(() => transition(b("APPROVED"), "FUND", creator), "FORBIDDEN");
  });
  it("a creator cannot act on someone else's booking", () => {
    fails(() => transition(b("DRAFT"), "SUBMIT", { role: "CREATOR", userId: "someone-else" }), "FORBIDDEN");
  });
  it("a house admin cannot act on another house's booking", () => {
    fails(() => transition(b("PENDING_APPROVAL"), "APPROVE", { role: "HOUSE_ADMIN", userId: "a2", houseId: "h2" }), "FORBIDDEN");
    fails(() => transition(b("PENDING_APPROVAL"), "REJECT", { role: "HOUSE_ADMIN", userId: "a2", houseId: null }, { reason: "x" }), "FORBIDDEN");
  });
  it("ops can cancel but not approve", () => {
    expect(transition(b("DRAFT"), "CANCEL", { role: "OPS", userId: "o1" }).to).toBe("CANCELLED");
    fails(() => transition(b("PENDING_APPROVAL"), "APPROVE", { role: "OPS", userId: "o1" }), "FORBIDDEN");
  });
});

describe("submit rules", () => {
  it("needs both dates", () => {
    fails(() => transition(b("DRAFT", { pickupAt: null }), "SUBMIT", creator), "INVALID");
    fails(() => transition(b("DRAFT", { returnAt: null }), "SUBMIT", creator), "INVALID");
  });
  it("needs the return after the pickup", () => {
    const d = new Date("2026-12-20T04:30:00Z");
    fails(() => transition(b("DRAFT", { pickupAt: d, returnAt: d }), "SUBMIT", creator), "INVALID");
    fails(() => transition(b("DRAFT", { pickupAt: d, returnAt: new Date("2026-12-19T04:30:00Z") }), "SUBMIT", creator), "INVALID");
  });
});

describe("reject needs a reason", () => {
  it("refuses an empty or blank reason", () => {
    fails(() => transition(b("PENDING_APPROVAL"), "REJECT", admin), "INVALID");
    fails(() => transition(b("PENDING_APPROVAL"), "REJECT", admin, { reason: "   " }), "INVALID");
  });
  it("records the reason in the audit entry", () => {
    const r = transition(b("PENDING_APPROVAL"), "REJECT", admin, { reason: "Booked for another shoot" });
    expect(r.audit.after).toMatchObject({ status: "REJECTED", reason: "Booked for another shoot" });
  });
});

describe("audit entry", () => {
  it("describes who moved what, from and to", () => {
    const { audit } = transition(b("DRAFT"), "SUBMIT", creator);
    expect(audit).toEqual({ actorId: "c1", action: "booking.submit", entity: "Booking", entityId: "b1", before: { status: "DRAFT" }, after: { status: "PENDING_APPROVAL" } });
  });
  it("uses a null actor for system events", () => {
    expect(transition(b("APPROVED"), "FUND", { role: "SYSTEM" }).audit.actorId).toBeNull();
  });
});

describe("allowedEvents", () => {
  it("lists what a status accepts", () => {
    expect(allowedEvents("PENDING_APPROVAL").sort()).toEqual(["APPROVE", "CANCEL", "REJECT"]);
    expect(allowedEvents("SETTLED")).toEqual([]);
  });
});
