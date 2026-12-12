import { describe, expect, it } from "vitest";
import { canMoveSubstitution, evaluatePickScan, handoverReadiness, isOnSlotGrid, newPickupCode, pickupSlots, sectionOf, substitutionDiff, whenYouScan, type PickContext } from "@/lib/domain/jobs";
import { istDayStart } from "@/lib/domain/time";

const now = new Date("2026-12-14T05:00:00Z"); // 10:30 in India
const job = (dueMin: number, status = "OPEN" as const, same = true) => ({ status, dueAt: new Date(now.getTime() + dueMin * 60_000), doneAt: null, _same: same });

describe("sections", () => {
  it("NOW is due within the hour or already late; NEXT is later today; LATER another day; DONE once finished", () => {
    expect(sectionOf(job(45), now)).toBe("NOW"); expect(sectionOf(job(-30), now)).toBe("NOW");
    expect(sectionOf(job(120), now)).toBe("NEXT"); expect(sectionOf(job(60 * 24 * 2), now)).toBe("LATER");
    expect(sectionOf({ status: "DONE", dueAt: now, doneAt: now }, now)).toBe("DONE");
  });
});

describe("when you scan", () => {
  it("states the consequences of a pick in plain words, with the real count and the customer's name", () => {
    expect(whenYouScan("PICK", { renter: "Aarav Shah", count: 5 })).toEqual([
      "Each item is marked picked and reserved to this order.", "Aarav is notified as each item is packed.", "When all 5 are scanned, the order becomes READY and Aarav is asked to confirm a pickup slot.",
    ]);
  });
  it("has its own list for handover, return, inspection and intake", () => {
    for (const t of ["HANDOVER", "RETURN", "INSPECTION", "INTAKE"] as const) { const l = whenYouScan(t, { renter: "Aarav Shah", count: 3 }); expect(l.length).toBeGreaterThanOrEqual(2); expect(new Set(l).size).toBe(l.length); }
    expect(whenYouScan("RETURN", { renter: "Aarav Shah", count: 3 }).join(" ")).toContain("n / 3");
  });
});

describe("a pick scan", () => {
  const base: PickContext = {
    jobStatus: "IN_PROGRESS", orderStatus: "FUNDED", staffHouseId: "h1", orderCode: "SS-AAAAA", renter: "Aarav Shah",
    item: { id: "i1", name: "Aputure 300d II", status: "AVAILABLE", houseId: "h1", modelKey: "aputure-300d-ii" },
    lines: [{ id: "l1", itemId: "i1", name: "Aputure 300d II", modelKey: "aputure-300d-ii", picked: false, substitutionOpen: false }, { id: "l2", itemId: "i2", name: "Sony FX3", modelKey: "sony-fx3", picked: false, substitutionOpen: false }],
    elsewhere: null,
  };
  const r = (o: Partial<PickContext>) => evaluatePickScan({ ...base, ...o });
  it("accepts an item in the order that is still to pick", () => expect(r({})).toEqual({ ok: true, lineId: "l1" }));
  it("refuses a second scan of the same unit", () => expect(r({ lines: [{ ...base.lines[0], picked: true }, base.lines[1]] })).toMatchObject({ ok: false, code: "ALREADY_SCANNED" }));
  it("says whose order a unit belongs to, and when", () => {
    expect(r({ item: { ...base.item!, id: "x" }, elsewhere: { code: "SS-9K2LQ", pickupAt: new Date("2026-12-18T04:30:00Z") } })).toMatchObject({ ok: false, code: "WRONG_ORDER", message: "BELONGS TO SS-9K2LQ · PICKUP 18 DEC" });
  });
  it("refuses a unit under repair, and offers a swap", () => {
    const x = r({ item: { ...base.item!, status: "UNDER_REPAIR" } }); expect(x).toMatchObject({ ok: false, code: "UNDER_REPAIR", canPropose: true });
  });
  it("says so when the label is not in the system, or is another house's", () => {
    expect(r({ item: null })).toMatchObject({ code: "UNKNOWN_LABEL", message: expect.stringContaining("Not in the system") });
    expect(r({ item: { ...base.item!, houseId: "h2" } })).toMatchObject({ code: "OTHER_HOUSE_ITEM" });
  });
  it("offers a silent swap for a free unit of the same model, and a proposal for any unbooked unit", () => {
    const same = r({ item: { id: "x", name: "Aputure 300d II (2)", status: "AVAILABLE", houseId: "h1", modelKey: "aputure-300d-ii" } });
    expect(same).toMatchObject({ ok: false, code: "NOT_IN_ORDER", sameModelLineId: "l1", canPropose: true });
    const other = r({ item: { id: "x", name: "Amaran 200x", status: "AVAILABLE", houseId: "h1", modelKey: "aputure-amaran-200x" } });
    expect(other).toMatchObject({ code: "NOT_IN_ORDER", canPropose: true }); expect((other as { sameModelLineId?: string }).sameModelLineId).toBeUndefined();
  });
  it("blocks while the job is blocked, waits while a change is open, and refuses a closed order", () => {
    expect(r({ jobStatus: "BLOCKED" })).toMatchObject({ code: "JOB_BLOCKED" });
    expect(r({ lines: [{ ...base.lines[0], substitutionOpen: true }, base.lines[1]] })).toMatchObject({ code: "SUBSTITUTE_WAITING" });
    expect(r({ orderStatus: "APPROVED" })).toMatchObject({ code: "ORDER_CLOSED" });
  });
});

describe("substitutions", () => {
  it("compute the price and deposit difference over the days", () => {
    expect(substitutionDiff({ dayRatePaise: 220000, depositPaise: 2_625_000 }, { dayRatePaise: 110000, depositPaise: 1_050_000 }, 3)).toEqual({ priceDiffPaise: -330000, depositDiffPaise: -1_575_000 });
  });
  it("only move forward, once", () => {
    expect(canMoveSubstitution("PROPOSED", "APPROVED")).toBe(true); expect(canMoveSubstitution("APPROVED", "ACCEPTED")).toBe(true);
    expect(canMoveSubstitution("PROPOSED", "ACCEPTED")).toBe(false); expect(canMoveSubstitution("ACCEPTED", "DECLINED")).toBe(false); expect(canMoveSubstitution("DECLINED", "APPROVED")).toBe(false);
  });
});

describe("pickup slots", () => {
  const day = "2026-12-14";
  it("run in 15-minute steps from opening to closing, the last starting 15 minutes before", () => {
    const s = pickupSlots({ dayKey: day, opensAt: 600, closesAt: 720, now: new Date("2026-12-14T00:00:00Z"), taken: [] });
    expect(s).toHaveLength(8); expect(s[0].toISOString()).toBe("2026-12-14T04:30:00.000Z"); expect(s[7].toISOString()).toBe("2026-12-14T06:15:00.000Z");
  });
  it("leave out slots already past and slots that are full", () => {
    const full = new Date(istDayStart(day).getTime() + 615 * 60_000);
    const s = pickupSlots({ dayKey: day, opensAt: 600, closesAt: 720, now: new Date("2026-12-14T04:50:00Z"), taken: [full, full, full] });
    expect(s.map((x) => x.toISOString())).not.toContain(full.toISOString()); expect(s[0].getTime()).toBeGreaterThan(new Date("2026-12-14T04:50:00Z").getTime());
    const two = pickupSlots({ dayKey: day, opensAt: 600, closesAt: 720, now: new Date("2026-12-14T00:00:00Z"), taken: [full, full] });
    expect(two.map((x) => x.toISOString())).toContain(full.toISOString()); // two of three is still open
  });
  it("accept only times on the grid, inside the opening hours", () => {
    expect(isOnSlotGrid(new Date("2026-12-14T04:30:00Z"), 600, 1080)).toBe(true);
    expect(isOnSlotGrid(new Date("2026-12-14T04:40:00Z"), 600, 1080)).toBe(false); // 10:10
    expect(isOnSlotGrid(new Date("2026-12-14T03:30:00Z"), 600, 1080)).toBe(false); // 09:00, before opening
    expect(isOnSlotGrid(new Date("2026-12-14T12:30:00Z"), 600, 1080)).toBe(false); // 18:00, closing
  });
  it("make six-character codes with no look-alike characters", () => {
    const c = newPickupCode((n) => Math.floor(Math.random() * n)); expect(c).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });
});

describe("the handover rule", () => {
  const ok = { status: "FUNDED", packedAt: new Date(), pickupSlot: new Date() };
  it("lets the counter hand over only when packed, funded and a slot is chosen", () => {
    expect(handoverReadiness(ok)).toEqual({ ready: true });
    expect(handoverReadiness({ ...ok, pickupSlot: null })).toMatchObject({ ready: false, waitingFor: "SLOT", label: "WAITING FOR CUSTOMER · PICKUP SLOT" });
    expect(handoverReadiness({ ...ok, packedAt: null })).toMatchObject({ ready: false, waitingFor: "PICKING" });
    expect(handoverReadiness({ ...ok, status: "APPROVED" })).toMatchObject({ ready: false, waitingFor: "PAYMENT" });
  });
});
