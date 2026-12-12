import { describe, expect, it } from "vitest";
import { availabilityLine, categoryBySlug, filterModels, oftenWith, rangeLabel, RACK_CATEGORIES, type RackModel } from "@/lib/gear-rack";

describe("the availability line", () => {
  const range = { from: "2026-12-14", to: "2026-12-16" };
  it("says how many are free for the dates", () => expect(availabilityLine({ total: 4, free: 3, nextFree: null, range })).toBe("3 OF 4 FREE · 14–16 DEC"));
  it("says when it is next free when none is", () => expect(availabilityLine({ total: 2, free: 0, nextFree: "2026-12-19", range })).toBe("BOOKED · NEXT FREE 19 DEC"));
  it("counts what is in stock with no dates", () => expect(availabilityLine({ total: 3, free: 3, nextFree: null, range: null })).toBe("3 IN STOCK"));
  it("says none in stock when none can be booked", () => expect(availabilityLine({ total: 0, free: 0, nextFree: null, range })).toBe("NONE IN STOCK"));
  it("writes a range across months", () => expect(rangeLabel("2026-12-30", "2027-01-02")).toBe("30 DEC – 2 JAN"));
});

describe("often rented with", () => {
  it("takes three models from the kits this one appears in", () => {
    const w = oftenWith("sony-fx3"); expect(w).toHaveLength(3); expect(w).not.toContain("sony-fx3");
  });
  it("is stable and returns nothing for a model that is in no kit", () => { expect(oftenWith("sony-fx3")).toEqual(oftenWith("sony-fx3")); expect(oftenWith("nope")).toEqual([]); });
});

describe("filters", () => {
  const m = (o: Partial<RackModel>): RackModel => ({ modelKey: "a", name: "Aputure 300d II", brand: "Aputure", slug: "lighting", ratePaise: 250000, depositPaise: 1, total: 3, free: 2, nextFree: null, ...o });
  const all = [m({}), m({ modelKey: "b", name: "Sony FX3", brand: "Sony", slug: "cameras", ratePaise: 450000, total: 1, free: 0 }), m({ modelKey: "c", name: "DJI RS 3", brand: "DJI", slug: "gimbals", ratePaise: 90000, total: 0, free: 0 })];
  const keys = (f: Parameters<typeof filterModels>[1]) => filterModels(all, f).map((x) => x.modelKey);
  it("by category, brand and search", () => { expect(keys({ category: "cameras" })).toEqual(["b"]); expect(keys({ brand: "DJI" })).toEqual(["c"]); expect(keys({ q: "300d" })).toEqual(["a"]); expect(keys({ q: "sony" })).toEqual(["b"]); });
  it("by day rate in rupees", () => { expect(keys({ min: 1000, max: 3000 })).toEqual(["a"]); });
  it("in stock now: units that can be booked; with dates, units free for them", () => {
    expect(keys({ stock: true })).toEqual(["a", "b"]);
    expect(keys({ stock: true, from: "2026-12-14", to: "2026-12-16" })).toEqual(["a"]);
  });
  it("has six categories with unique slugs", () => { expect(new Set(RACK_CATEGORIES.map((c) => c.slug)).size).toBe(6); expect(categoryBySlug("lenses")?.drawing).toBe("lens"); expect(categoryBySlug("x")).toBeNull(); });
});
