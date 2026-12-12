import { describe, expect, it } from "vitest";
import { daysBetween, parseItems, readBrief, resolveRequirements, summarise, type Defaults, type Entered, type FromBrief } from "@/lib/domain/requirements";

const defaults: Defaults = { houseCity: "Bengaluru", templateItems: [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 2 }] };
const r = (e: Entered = {}, b: FromBrief = {}, d: Defaults = defaults) => resolveRequirements(e, b, d);

describe("every field: entered beats the brief, the brief beats the default", () => {
  const cases: [string, Entered, FromBrief, (x: ReturnType<typeof r>) => unknown, unknown, unknown, unknown][] = [
    // name, entered, brief, read, enteredValue, briefValue, assumedValue
    ["shoot type", { shootType: "food" }, { shootType: "product" }, (x) => x.shootType, "food", "product", null],
    ["days", { days: 4 }, { days: 2 }, (x) => x.days, 4, 2, 1],
    ["city", { city: "Mysuru" }, { city: "Goa" }, (x) => x.city, "Mysuru", "Goa", "Bengaluru"],
    ["setting", { setting: "studio" }, { setting: "outdoor" }, (x) => x.setting, "studio", "outdoor", null],
    ["items", { items: [{ category: "GIMBAL", qty: 1 }] }, { items: [{ category: "AUDIO", qty: 1 }] }, (x) => x.items, [{ category: "GIMBAL", qty: 1 }], [{ category: "AUDIO", qty: 1 }], defaults.templateItems],
    ["budget", { budgetPaise: 500000 }, { budgetPaise: 900000 }, (x) => x.budgetPaise, 500000, 900000, null],
    ["crew", { crew: 5 }, { crew: 3 }, (x) => x.crew, 5, 3, 1],
    ["deliverable kind", { deliverableKind: "photo" }, { deliverableKind: "video" }, (x) => x.deliverableKind, "photo", "video", "video"],
    ["resolution", { resolution: "6K" }, { resolution: "4K" }, (x) => x.resolution, "6K", "4K", null],
  ];
  for (const [name, entered, brief, read, ev, bv, av] of cases) {
    it(name, () => {
      expect(read(r(entered, brief))).toEqual({ value: ev, origin: "ENTERED" });
      expect(read(r({}, brief))).toEqual({ value: bv, origin: "FROM_BRIEF" });
      expect(read(r(entered, {}))).toEqual({ value: ev, origin: "ENTERED" });
      expect(read(r({}, {}))).toEqual({ value: av, origin: "ASSUMED" });
    });
  }
  it("treats blank entries as not entered", () => {
    expect(r({ city: "  ", items: [], days: null, shootType: "" }, { city: "Goa" }).city).toEqual({ value: "Goa", origin: "FROM_BRIEF" });
    expect(r({ items: [] }).items.origin).toBe("ASSUMED");
  });
});

describe("defaults follow the shoot type and the other values", () => {
  it("days: 1 for product and food, 3 for travel, 1 otherwise", () => {
    expect(r({ shootType: "product" }).days).toEqual({ value: 1, origin: "ASSUMED" });
    expect(r({ shootType: "food" }).days.value).toBe(1);
    expect(r({ shootType: "travel vlog" }).days.value).toBe(3);
    expect(r({ shootType: "interview" }).days.value).toBe(1);
    expect(r({}, { shootType: "travel vlog" }).days.value).toBe(3); // a type read from the brief counts too
  });
  it("a brief's days beat the travel default; entered days beat both", () => {
    expect(r({ shootType: "travel vlog" }, { days: 2 }).days).toEqual({ value: 2, origin: "FROM_BRIEF" });
    expect(r({ shootType: "travel vlog", days: 5 }, { days: 2 }).days).toEqual({ value: 5, origin: "ENTERED" });
  });
  it("entered dates decide the days, whatever else says", () => {
    const x = r({ dates: { pickup: "2026-12-14", return: "2026-12-16" }, days: 9 }, { days: 4 });
    expect(x.days).toEqual({ value: 2, origin: "ENTERED" }); expect(x.dates.origin).toBe("ENTERED");
    expect(r({}, {}).dates).toEqual({ value: null, origin: "ASSUMED" });
  });
  it("counts days across a month end and never fewer than one", () => {
    expect(daysBetween({ pickup: "2026-12-30", return: "2027-01-02" })).toBe(3);
    expect(daysBetween({ pickup: "2026-12-14", return: "2026-12-14" })).toBe(1);
  });
  it("location defaults to the house's city; items to the shoot type's template; budget to no cap", () => {
    const x = r({ shootType: "product" });
    expect(x.city).toEqual({ value: "Bengaluru", origin: "ASSUMED" }); expect(x.items.value).toEqual(defaults.templateItems); expect(x.budgetPaise.value).toBeNull();
  });
  it("crew and deliverables get sensible defaults by shoot type", () => {
    expect(r({ shootType: "interview" }).crew.value).toBe(2); expect(r({ shootType: "product" }).deliverableKind.value).toBe("both"); expect(r({ shootType: "travel vlog" }).deliverableKind.value).toBe("video");
  });
});

describe("combinations", () => {
  it("each field takes its own source", () => {
    const x = r({ city: "Goa", crew: 4 }, { days: 2, budgetPaise: 800000, city: "Pune" }, defaults);
    expect([x.city.origin, x.days.origin, x.budgetPaise.origin, x.crew.origin, x.items.origin]).toEqual(["ENTERED", "FROM_BRIEF", "FROM_BRIEF", "ENTERED", "ASSUMED"]);
    expect(x.city.value).toBe("Goa");
  });
  it("free-text items entered by the customer win over the brief's and the template", () => {
    const x = r({ itemsText: "two lights and a gimbal" }, { items: [{ category: "AUDIO", qty: 1 }] });
    expect(x.items).toEqual({ value: [{ category: "LIGHTING", qty: 2 }, { category: "GIMBAL", qty: 1 }], origin: "ENTERED" });
  });
  it("free text nobody can read falls back to the brief, then the template", () => {
    expect(r({ itemsText: "something nice" }, { items: [{ category: "AUDIO", qty: 1 }] }).items.origin).toBe("FROM_BRIEF");
    expect(r({ itemsText: "something nice" }).items.origin).toBe("ASSUMED");
  });
  it("is pure: the same inputs give the same output and nothing is changed", () => {
    const e: Entered = { days: 2, items: [{ category: "LENS", qty: 1 }] }; const copy = JSON.parse(JSON.stringify(e));
    expect(r(e)).toEqual(r(e)); expect(e).toEqual(copy);
  });
});

describe("reading free text", () => {
  it("parses quantities and categories", () => {
    expect(parseItems("two lights and a gimbal")).toEqual([{ category: "LIGHTING", qty: 2 }, { category: "GIMBAL", qty: 1 }]);
    expect(parseItems("3 lenses, a camera, a wireless mic")).toEqual([{ category: "LENS", qty: 3 }, { category: "CAMERA", qty: 1 }, { category: "AUDIO", qty: 1 }]);
    expect(parseItems("nothing useful")).toEqual([]);
  });
  it("finds a named model", () => {
    expect(parseItems("Aputure 300d and a gimbal")).toEqual([{ category: "LIGHTING", qty: 1, modelKey: "aputure-300d-ii" }, { category: "GIMBAL", qty: 1 }]);
    expect(parseItems("a Sony FX3")[0]).toMatchObject({ modelKey: "sony-fx3", category: "CAMERA" });
  });
  it("lets the longer model name win over a shorter one inside it", () => {
    expect(parseItems("DJI RS 3 Pro").map((x) => x.modelKey)).toEqual(["dji-rs-3-pro"]);
    expect(parseItems("DJI RS 3").map((x) => x.modelKey)).toEqual(["dji-rs-3"]);
  });
  it("reads budget, crew, photo or video, resolution and setting from a brief", () => {
    const b = readBrief("Budget: ₹25,000 for rentals. Crew of 3. Deliver 4K video and stills. Shot in a studio.");
    expect(b).toMatchObject({ budgetPaise: 2_500_000, crew: 3, deliverableKind: "both", resolution: "4K", setting: "studio" });
    expect(readBrief("budget Rs 40k").budgetPaise).toBe(4_000_000);
    expect(readBrief("a reel").deliverableKind).toBe("video");
    expect(readBrief("nothing here")).toMatchObject({ budgetPaise: null, crew: null, deliverableKind: null, resolution: null, setting: null, items: null });
  });
  it("reads a gear line", () => { expect(readBrief("Gear needed: two lights and a gimbal").items).toEqual([{ category: "LIGHTING", qty: 2 }, { category: "GIMBAL", qty: 1 }]); });
});

describe("the one-line summary", () => {
  it("names days, city, type, requested items and how many values were assumed", () => {
    expect(summarise(r({ shootType: "product", days: 3, city: "Indiranagar", itemsText: "two lights" }), "Product")).toBe("Built for 3 days in Indiranagar, product shoot, 2 items requested. 2 values assumed.");
  });
});
