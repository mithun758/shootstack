import { describe, expect, it } from "vitest";
import { checklistState, evaluateScan, requiredShots, validateHandover, type ScanContext } from "@/lib/domain/handover";

const NOW = new Date("2026-12-14T06:00:00Z"); // 14 Dec, 11:30 am IST
const base = (over: Partial<ScanContext> = {}): ScanContext => ({
  now: NOW, staffHouseId: "h1",
  booking: { status: "FUNDED", houseId: "h1", pickupAt: new Date("2026-12-14T04:30:00Z"), renterName: "Ananya Rao" },
  item: { name: "Sony FX3", houseId: "h1", status: "AVAILABLE" },
  line: { lineStatus: "APPROVED", handedOver: false, returned: false },
  ...over,
});
const code = (phase: "PICKUP" | "RETURN", c: ScanContext) => { const r = evaluateScan(phase, c); return r.ok ? "OK" : r.code; };

describe("pickup scan: the right item passes", () => {
  it("accepts an approved line on the pickup day for a funded booking", () => expect(evaluateScan("PICKUP", base())).toEqual({ ok: true }));
  it("treats any time on the pickup day in IST as today", () => {
    expect(code("PICKUP", base({ now: new Date("2026-12-13T18:31:00Z") }))).toBe("OK"); // 12:01 am IST on the 14th
    expect(code("PICKUP", base({ now: new Date("2026-12-14T18:29:00Z") }))).toBe("OK"); // 11:59 pm IST on the 14th
  });
});

describe("pickup scan: every refusal is specific", () => {
  it("unknown label", () => {
    const r = evaluateScan("PICKUP", base({ item: null, line: null }));
    expect(r).toEqual({ ok: false, code: "UNKNOWN_LABEL", message: "We do not recognise that label. Check it is a ShootStack QR label and try again." });
  });
  it("an item from another house", () => expect(code("PICKUP", base({ item: { name: "x", houseId: "h2", status: "AVAILABLE" }, line: null }))).toBe("OTHER_HOUSE_ITEM"));
  it("the wrong item names whose it is", () => {
    const r = evaluateScan("PICKUP", base({ line: null, elsewhere: { renterName: "Rohan Mehta", pickupAt: new Date("2026-12-14T04:30:00Z") } }));
    expect(r).toMatchObject({ ok: false, code: "BOOKED_FOR_SOMEONE_ELSE", message: "This item is booked for Rohan Mehta on 14 Dec 2026, not Ananya Rao." });
  });
  it("an item that is not in the booking at all", () => {
    expect(evaluateScan("PICKUP", base({ line: null }))).toMatchObject({ code: "NOT_IN_BOOKING", message: "Sony FX3 is not part of Ananya Rao's booking." });
  });
  it("a booking that has not been paid", () => {
    expect(evaluateScan("PICKUP", base({ booking: { ...base().booking, status: "APPROVED" } }))).toMatchObject({ code: "NOT_FUNDED", message: "This booking is not paid yet. Ananya Rao needs to finish payment before pickup." });
  });
  it("too early and too late name the date", () => {
    expect(evaluateScan("PICKUP", base({ now: new Date("2026-12-13T05:00:00Z") }))).toMatchObject({ code: "WRONG_DATE_EARLY", message: "This pickup is on 14 Dec 2026, not today." });
    expect(evaluateScan("PICKUP", base({ now: new Date("2026-12-15T05:00:00Z") }))).toMatchObject({ code: "WRONG_DATE_LATE" });
  });
  it("midnight in India is the edge, not midnight UTC", () => {
    expect(code("PICKUP", base({ now: new Date("2026-12-14T18:31:00Z") }))).toBe("WRONG_DATE_LATE"); // 12:01 am IST on the 15th
  });
  it("a rejected line, an item already handed over, and one under repair", () => {
    expect(code("PICKUP", base({ line: { lineStatus: "REJECTED", handedOver: false, returned: false } }))).toBe("LINE_NOT_APPROVED");
    expect(code("PICKUP", base({ line: { lineStatus: "APPROVED", handedOver: true, returned: false } }))).toBe("ALREADY_HANDED_OVER");
    expect(code("PICKUP", base({ item: { name: "x", houseId: "h1", status: "UNDER_REPAIR" } }))).toBe("UNDER_REPAIR");
  });
  it("a booking that is another house's, cancelled, or already out", () => {
    expect(code("PICKUP", base({ booking: { ...base().booking, houseId: "h2" } }))).toBe("OTHER_HOUSE_BOOKING");
    expect(code("PICKUP", base({ booking: { ...base().booking, status: "CANCELLED" } }))).toBe("NOT_ACTIVE");
    expect(code("PICKUP", base({ booking: { ...base().booking, status: "PICKED_UP" } }))).toBe("ALREADY_PICKED_UP");
  });
  it("never says a bare Invalid and never blames", () => {
    const all = [base({ item: null, line: null }), base({ line: null }), base({ booking: { ...base().booking, status: "APPROVED" } }), base({ now: new Date("2026-12-20T05:00:00Z") })];
    for (const c of all) { const r = evaluateScan("PICKUP", c); expect(r.ok).toBe(false); if (!r.ok) { expect(r.message).not.toMatch(/^invalid$/i); expect(r.message.length).toBeGreaterThan(20); expect(r.message).not.toMatch(/you (did|should|failed)/i); } }
  });
});

describe("return scan", () => {
  const out = (over: Partial<ScanContext> = {}) => base({ booking: { ...base().booking, status: "PICKED_UP" }, line: { lineStatus: "APPROVED", handedOver: true, returned: false }, ...over });
  it("accepts an item that is out, on any day", () => {
    expect(code("RETURN", out())).toBe("OK");
    expect(code("RETURN", out({ now: new Date("2027-01-20T05:00:00Z") }))).toBe("OK"); // late returns are fine to scan
  });
  it("refuses an item that was never handed over, or is already back", () => {
    expect(evaluateScan("RETURN", out({ line: { lineStatus: "APPROVED", handedOver: false, returned: false } }))).toMatchObject({ code: "NEVER_HANDED_OVER", message: "Sony FX3 was never handed over to Ananya Rao." });
    expect(code("RETURN", out({ line: { lineStatus: "APPROVED", handedOver: true, returned: true } }))).toBe("ALREADY_RETURNED");
  });
  it("refuses a booking that is not out", () => {
    expect(code("RETURN", base())).toBe("NOT_PICKED_UP");
    expect(code("RETURN", out({ booking: { ...base().booking, status: "RETURNED_PENDING_INSPECTION" } }))).toBe("ALREADY_RETURNED");
  });
  it("refuses a stranger's item and an unknown label", () => {
    expect(code("RETURN", out({ line: null, elsewhere: { renterName: "Rohan", pickupAt: null } }))).toBe("BOOKED_FOR_SOMEONE_ELSE");
    expect(code("RETURN", out({ item: null, line: null }))).toBe("UNKNOWN_LABEL");
  });
});

describe("checklist and handover validation", () => {
  const components = ["Camera body", "Battery", "Charger"];
  const full = { "Camera body": "present", Battery: "present", Charger: "present" } as const;
  const shots = ["front", "back", "mount", "screen"];
  const ok = { components, checklist: { ...full }, category: "CAMERA", shotsProvided: shots, condition: "OK" as const, notes: "" };

  it("passes when everything is checked, photographed and stated", () => expect(validateHandover(ok)).toEqual({ ok: true }));
  it("blocks until every component is accounted for, naming what is left", () => {
    const r = validateHandover({ ...ok, checklist: { "Camera body": "present" } });
    expect(r).toMatchObject({ ok: false, errors: { checklist: "Tick every component, or report it missing. Still to check: Battery, Charger." } });
  });
  it("needs all four guided photos for the category", () => {
    expect(validateHandover({ ...ok, shotsProvided: ["front", "back"] })).toMatchObject({ ok: false, errors: { photos: "Add a photo for: mount, screen or display." } });
    expect(requiredShots("CAMERA")).toHaveLength(4);
    expect(requiredShots("LENS")).toEqual(["front", "back", "mount", "side"]);
    expect(requiredShots("SOMETHING_NEW")).toHaveLength(4);
  });
  it("a missing component forces DAMAGED, and damaged needs a note", () => {
    const missing = { ...ok, checklist: { ...full, Charger: "missing" as const } };
    expect(validateHandover(missing)).toMatchObject({ ok: false, errors: { condition: "A missing component means this item needs to be marked as damaged." } });
    expect(validateHandover({ ...missing, condition: "DAMAGED" })).toMatchObject({ ok: false, errors: { notes: "Say what is missing: Charger." } });
    expect(validateHandover({ ...missing, condition: "DAMAGED", notes: "Charger not returned" })).toEqual({ ok: true });
  });
  it("damaged without a missing component still needs a description", () => {
    expect(validateHandover({ ...ok, condition: "DAMAGED", notes: "  " })).toMatchObject({ ok: false, errors: { notes: "Describe what you see so the house can follow up." } });
  });
  it("reports every problem at once", () => {
    const r = validateHandover({ ...ok, checklist: {}, shotsProvided: [], condition: "DAMAGED", notes: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["checklist", "notes", "photos"]);
  });
  it("tracks state", () => expect(checklistState(components, { Battery: "missing", Charger: "present" })).toEqual({ unchecked: ["Camera body"], missing: ["Battery"], complete: false }));
});
