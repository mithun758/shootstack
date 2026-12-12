import { describe, expect, it } from "vitest";
import { drawingFor } from "@/lib/gear-models";
import { attributionFor, getGearImage, getGearImages, type ImageRow } from "@/lib/gear-image";
import { CATALOGUE } from "@/prisma/demo-world";
import { modelKeyFor } from "@/lib/gear-catalogue";

const row = (o: Partial<ImageRow>): ImageRow => ({ id: "a", modelKey: "sony-fx3", itemId: null, storagePath: "sony-fx3/a", width: 1600, height: 1067, source: "UPLOAD", author: null, licence: null, sourceUrl: null, status: "APPROVED", isCover: false, sortOrder: 0, ...o });
const item = { id: "unit-1", name: "Sony FX3 Cinema Line Camera", category: "CAMERA", modelKey: "sony-fx3" };

describe("which picture an item gets", () => {
  it("prefers the unit's own approved photo, then the model's cover, then the rest of the gallery", () => {
    const g = getGearImages(item, [row({ id: "m2", sortOrder: 2 }), row({ id: "mc", isCover: true, sortOrder: 5 }), row({ id: "own", itemId: "unit-1" })]);
    expect(g.gallery.map((x) => x.id)).toEqual(["own", "mc", "m2"]);
    expect(g.cover?.id).toBe("own");
  });
  it("uses the model's cover for a unit with no photos of its own", () => { expect(getGearImage(item, [row({ id: "x" }), row({ id: "c", isCover: true })])?.id).toBe("c"); });
  it("never returns a pending or a rejected picture, however it is passed in", () => {
    expect(getGearImage(item, [row({ status: "PENDING_REVIEW" }), row({ id: "r", status: "REJECTED", isCover: true })])).toBeNull();
  });
  it("does not use another model's pictures, or another unit's", () => {
    expect(getGearImage(item, [row({ modelKey: "sony-a7s-iii" }), row({ itemId: "unit-2" })])).toBeNull();
  });
  it("returns the stored size and the 640 and 1600 files, and a drawing when there is no picture", () => {
    const g = getGearImage(item, [row({ width: 1800, height: 1200 })])!;
    expect([g.width, g.height]).toEqual([1800, 1200]);
    expect(g.src.w640).toMatch(/sony-fx3\/a-640\.webp$/); expect(g.src.w1600).toMatch(/-1600\.webp$/);
    expect(getGearImages(item, []).drawing).toBe("camera");
  });
  it("gives every seeded item an answer with no pictures at all", () => {
    for (const c of CATALOGUE) { const g = getGearImages({ id: c[0], name: c[0], category: c[1], modelKey: modelKeyFor(c[0]) }, []); expect(g.cover).toBeNull(); expect(g.drawing).toBeTruthy(); }
  });
  it("draws grip for cages, matte boxes and tripods", () => { for (const n of ["Tilta Camera Cage for FX3", "SmallRig Matte Box Kit", "Manfrotto Nitrotech 612 Tripod"]) expect(drawingFor("CAMERA", n)).toBe("grip"); });
});

describe("credit lines", () => {
  it("need none for our own photos and always name author, licence and source for anyone else's", () => {
    expect(attributionFor({ source: "UPLOAD", author: null, licence: null, sourceUrl: null })).toBeNull();
    expect(attributionFor({ source: "WIKIMEDIA", author: "J. Doe", licence: "CC BY-SA 4.0", sourceUrl: "https://commons.wikimedia.org/wiki/File:X.jpg" })).toEqual({ text: "PHOTO · J. DOE · CC BY-SA 4.0 · WIKIMEDIA", url: "https://commons.wikimedia.org/wiki/File:X.jpg" });
    expect(getGearImage(item, [row({ source: "PEXELS", author: "A. Lens", licence: "Pexels", sourceUrl: "https://pexels.com/x" })])?.attribution?.text).toContain("PEXELS");
  });
});
