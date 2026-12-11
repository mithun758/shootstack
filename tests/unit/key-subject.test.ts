import { describe, expect, it } from "vitest";
import { key } from "../../scripts/key-subject-core";

/** Builds a green-screen image: a grey subject, an optional stray grey speck, and anything else. */
function image(w: number, h: number, paint: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = paint(x, y); data.set([r, g, b, 255], (y * w + x) * 4); }
  return { data, width: w, height: h };
}
const GREEN: [number, number, number] = [0, 255, 0];
const at = (img: { data: Uint8ClampedArray | Uint8Array | Buffer; width: number }, x: number, y: number) => { const i = (y * img.width + x) * 4; return { r: img.data[i], g: img.data[i + 1], b: img.data[i + 2], a: img.data[i + 3] }; };

describe("chroma key", () => {
  it("makes the backdrop transparent, keeps the subject, and trims to it", () => {
    const out = key(image(40, 30, (x, y) => (x >= 10 && x < 30 && y >= 5 && y < 25 ? [120, 120, 125] : GREEN)));
    expect([out.width, out.height]).toEqual([20, 20]);
    expect(at(out, 10, 10)).toMatchObject({ r: 120, g: 120, b: 125, a: 255 });
    expect(at(out, 0, 0).a).toBe(255); // the corner of the subject, not the backdrop
  });

  it("removes green spill from the edge: no pixel keeps a green lead", () => {
    // a subject with a green-tinted rim, as a real shot has
    const out = key(image(30, 30, (x, y) => (x >= 8 && x < 22 && y >= 8 && y < 22 ? (x === 8 || x === 21 ? [100, 130, 100] : [110, 110, 112]) : GREEN)));
    for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) { const p = at(out, x, y); if (p.a > 0) expect(p.g).toBeLessThanOrEqual(Math.max(p.r, p.b)); }
  });

  it("keeps only the largest region: a stray speck is dropped", () => {
    const out = key(image(60, 40, (x, y) => ((x >= 5 && x < 35 && y >= 5 && y < 35) || (x >= 50 && x < 54 && y >= 20 && y < 24) ? [130, 130, 130] : GREEN)));
    expect([out.width, out.height]).toEqual([30, 30]); // trimmed to the big region only
  });

  it("feathers the edge with a smooth ramp rather than a hard cut", () => {
    // a horizontal gradient from grey to green: alpha must fall through intermediate values
    const out = key(image(80, 20, (x) => { const t = x / 79; return [Math.round(120 * (1 - t)), Math.round(120 + 135 * t), Math.round(120 * (1 - t))]; }));
    const alphas = Array.from({ length: out.width }, (_, x) => at(out, x, 5).a);
    expect(alphas[0]).toBe(255);
    expect(alphas.some((a) => a > 10 && a < 245)).toBe(true);
    for (let i = 1; i < alphas.length; i++) expect(alphas[i]).toBeLessThanOrEqual(alphas[i - 1] + 1); // never gets more opaque as it gets greener
  });

  it("returns a 1 x 1 clear pixel when the whole frame is backdrop", () => {
    const out = key(image(10, 10, () => GREEN));
    expect([out.width, out.height]).toEqual([1, 1]);
    expect(out.data[3]).toBe(0);
  });
});
