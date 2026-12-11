import { describe, expect, it } from "vitest";
import { LENS, drawLens } from "@/lib/landing/lens-geometry";

describe("the lens drawing is computed in millimetres", () => {
  const d = drawLens(5);
  it("is about 120 mm long and 88 mm across, like a 24-70 mm f/2.8", () => { expect(d.lengthMm).toBe(120); expect(d.maxDiameterMm).toBe(88); });
  it("scales every millimetre to the same number of units", () => {
    const first = d.steps[0]; const last = d.steps[d.steps.length - 1];
    expect(last.x1 - first.x0).toBeCloseTo(120 * 5);
    for (const [i, s] of d.steps.entries()) {
      expect(s.x1 - s.x0).toBeCloseTo(LENS[i].lengthMm * 5);
      expect(s.bottom - s.top).toBeCloseTo(LENS[i].diameterMm * 5);
      expect((s.top + s.bottom) / 2).toBeCloseTo(d.axisY); // every segment is centred on the axis
    }
  });
  it("changes size with the scale and nothing else", () => {
    const big = drawLens(10);
    expect(big.steps[2].x1 - big.steps[2].x0).toBeCloseTo((d.steps[2].x1 - d.steps[2].x0) * 2);
  });
  it("has ribs only on the zoom and focus rings, inside them", () => {
    for (const s of d.steps) {
      if (s.key === "zoom" || s.key === "focus") { expect(s.ribs.length).toBeGreaterThan(5); s.ribs.forEach((x) => { expect(x).toBeGreaterThan(s.x0); expect(x).toBeLessThan(s.x1); }); }
      else expect(s.ribs).toEqual([]);
    }
  });
  it("closes the outline", () => { expect(d.outline.startsWith("M")).toBe(true); expect(d.outline.endsWith("Z")).toBe(true); });
});
