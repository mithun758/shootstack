import { describe, expect, it } from "vitest";
import { buildKit, type BuildInput, type Stock } from "@/lib/domain/kit-build";

const s_ = (id: string, category: string, rate: number, o: Partial<Stock> = {}): Stock => s(id, category, rate, o);
const s = (id: string, category: string, rate: number, o: Partial<Stock> = {}): Stock => ({ id, name: o.name ?? id, category, modelKey: o.modelKey ?? null, status: "AVAILABLE", dayRatePaise: rate * 100, ...o });
const stock = [s("cam1", "CAMERA", 3000), s("cam2", "CAMERA", 2000), s("lens1", "LENS", 800), s("lens2", "LENS", 500), s("light1", "LIGHTING", 1500), s("light2", "LIGHTING", 900), s("light3", "LIGHTING", 400), s("gim1", "GIMBAL", 1100)];
const base = { stock, days: 2, busy: {}, capPaise: null };
const ids = (r: ReturnType<typeof buildKit>) => r.lines.map((l) => l.itemId);

describe("requested items", () => {
  it("are always in the kit, ahead of template lines, and priced by the days", () => {
    const r = buildKit({ ...base, wanted: [{ category: "LIGHTING", qty: 1, must: false }, { category: "LIGHTING", qty: 2, must: true }] });
    expect(r.lines.filter((l) => l.must)).toHaveLength(2);
    expect(ids(r)).toHaveLength(3);
    expect(r.rentalPaise).toBe((1500 + 900 + 400) * 100 * 2);
  });
  it("a named model is matched by model key", () => {
    const r = buildKit({ ...base, stock: [...stock, s("fx3a", "CAMERA", 4000, { modelKey: "sony-fx3" })], wanted: [{ category: "CAMERA", qty: 1, modelKey: "sony-fx3", must: true }] });
    expect(ids(r)).toEqual(["fx3a"]);
  });
  it("stay, marked unavailable, with the next free date and the closest free alternatives, when booked", () => {
    const r = buildKit({ ...base, busy: { gim1: "2026-12-19" }, wanted: [{ category: "GIMBAL", qty: 1, must: true }] });
    expect(r.lines).toEqual([{ itemId: "gim1", must: true, unavailable: { nextFree: "2026-12-19", alternatives: [] } }]);
    // A named model that is booked: the other free cameras are offered instead.
    const fx = s_("fx3a", "CAMERA", 4000, { modelKey: "sony-fx3" });
    const r2 = buildKit({ ...base, stock: [...stock, fx, s_("cam3", "CAMERA", 2500)], busy: { fx3a: "2026-12-18" }, wanted: [{ category: "CAMERA", qty: 1, modelKey: "sony-fx3", must: true }] });
    expect(r2.lines).toEqual([{ itemId: "fx3a", must: true, unavailable: { nextFree: "2026-12-18", alternatives: ["cam2", "cam3", "cam1"] } }]); // cheapest first
  });
  it("prefer a free unit over a booked one, and only fall back to booked when no unit is free", () => {
    const r = buildKit({ ...base, busy: { cam2: "2026-12-18" }, wanted: [{ category: "CAMERA", qty: 1, must: true }] });
    expect(r.lines[0]).toMatchObject({ itemId: "cam1", unavailable: null });
  });
  it("are never swapped for a cheaper unit to meet a cap", () => {
    const r = buildKit({ ...base, capPaise: 100, wanted: [{ category: "CAMERA", qty: 1, must: true }] });
    expect(ids(r)).toEqual(["cam1"]);
  });
  it("a template line never takes a unit the customer asked for", () => {
    const r = buildKit({ ...base, stock: [s("l1", "LENS", 500), s("l2", "LENS", 800)], wanted: [{ category: "LENS", qty: 1, must: false }, { category: "LENS", qty: 1, must: true, modelKey: undefined }] });
    expect(r.lines.map((l) => [l.itemId, l.must])).toEqual([["l1", true], ["l2", false]]);
  });
  it("report what the house cannot cover at all", () => {
    const r = buildKit({ ...base, wanted: [{ category: "AUDIO", qty: 2, must: true }] });
    expect(r.lines).toEqual([]); expect(r.missing).toEqual([{ category: "AUDIO", qty: 2, must: true, modelKey: undefined }]);
  });
});

describe("a template line", () => {
  it("never takes a booked unit; it comes up short instead", () => {
    const r = buildKit({ ...base, busy: { gim1: "2026-12-19" }, wanted: [{ category: "GIMBAL", qty: 1, must: false }] });
    expect(r.lines).toEqual([]); expect(r.missing[0]).toMatchObject({ category: "GIMBAL", qty: 1, must: false });
  });
});

describe("the budget cap", () => {
  const wanted: BuildInput["wanted"] = [{ category: "CAMERA", qty: 1, must: false }, { category: "LIGHTING", qty: 1, must: false }, { category: "LENS", qty: 1, must: false }];
  it("is met by swapping the lines nobody asked for to cheaper units", () => {
    const r = buildKit({ ...base, wanted, capPaise: (2000 + 500 + 400) * 100 * 2 });
    expect(r.rentalPaise).toBeLessThanOrEqual((2000 + 500 + 400) * 100 * 2); expect(r.overCapPaise).toBe(0); expect(r.fixes).toEqual([]);
    expect(ids(r).sort()).toEqual(["cam2", "lens2", "light3"]);
  });
  it("leaves the kit alone when it is already under", () => {
    const r = buildKit({ ...base, wanted, capPaise: 10_000_000 }); expect(ids(r)).toEqual(["cam1", "light1", "lens1"]);
  });
  it("shows the overshoot and the cheapest swaps that would fix it when the cap cannot be met", () => {
    const r = buildKit({ ...base, wanted: [{ category: "CAMERA", qty: 1, must: true }, { category: "LIGHTING", qty: 1, must: true }], capPaise: 3000 * 100 });
    expect(ids(r).sort()).toEqual(["cam1", "light1"]); // requested: untouched
    expect(r.overCapPaise).toBe((3000 + 1500) * 100 * 2 - 3000 * 100);
    expect(r.fixes.length).toBeGreaterThan(0);
    expect(r.fixes[0]).toMatchObject({ fromId: "light1", toId: "light3" }); // biggest saving first
    expect(r.fixes.every((f) => f.savingPaise > 0)).toBe(true);
  });
  it("no cap means no limit", () => { const r = buildKit({ ...base, wanted, capPaise: null }); expect(r.overCapPaise).toBe(0); });
});

describe("preference", () => {
  it("uses a preferred free camera for an unnamed camera line", () => {
    const r = buildKit({ ...base, wanted: [{ category: "CAMERA", qty: 1, must: false }], prefer: ["cam2"] }); expect(ids(r)).toEqual(["cam2"]);
  });
});

describe("lines the customer already chose", () => {
  it("are kept, counted against what is asked for, and never swapped for a cap", () => {
    const r = buildKit({ ...base, keep: ["cam1"], wanted: [{ category: "CAMERA", qty: 1, must: true }, { category: "LENS", qty: 1, must: false }], capPaise: 1 });
    expect(r.lines.map((l) => l.itemId).sort()).toEqual(["cam1", "lens2"]); // no second camera; the lens line was swapped to the cheaper unit
    expect(r.lines.find((l) => l.itemId === "cam1")?.must).toBe(true);
  });
});
