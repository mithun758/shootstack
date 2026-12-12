import { describe, expect, it } from "vitest";
import { BRANDS, GEAR_CATALOGUE, modelByKey, modelKeyFor } from "@/lib/gear-catalogue";
import { CATALOGUE } from "@/prisma/demo-world";

describe("the model catalogue", () => {
  it("has a unique key for every model, in lower-case words", () => {
    expect(new Set(GEAR_CATALOGUE.map((g) => g.key)).size).toBe(GEAR_CATALOGUE.length);
    for (const g of GEAR_CATALOGUE) expect(g.key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it("covers every seeded item exactly", () => { expect(CATALOGUE.filter((c) => !modelKeyFor(c[0])).map((c) => c[0])).toEqual([]); expect(GEAR_CATALOGUE).toHaveLength(CATALOGUE.length); });
  it("gives every model search terms, a brand and a category that matches the seed", () => {
    for (const c of CATALOGUE) { const g = GEAR_CATALOGUE.find((x) => x.name === c[0])!; expect(g.terms.length).toBeGreaterThan(0); expect(g.brand.length).toBeGreaterThan(1); expect(g.category).toBe(c[1]); }
  });
  it("looks a model up by key and lists the brands", () => { expect(modelByKey("sony-fx3")?.brand).toBe("Sony"); expect(modelByKey("nope")).toBeNull(); expect(BRANDS).toContain("Aputure"); });
});
