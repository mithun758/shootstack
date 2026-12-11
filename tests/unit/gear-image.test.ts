import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GEAR_MODELS, drawingFor, gearModelFor, imageKeyFor } from "@/lib/gear-models";
import { getGearImage, type GearManifest } from "@/lib/gear-image";
import { CATALOGUE } from "@/prisma/demo-world";

const manifest: GearManifest = { "lens-prime": { full: { width: 1600, height: 1000 }, small: { width: 640, height: 400 } } };

describe("the gear models", () => {
  it("are between 15 and 18, each with a unique key", () => {
    expect(GEAR_MODELS.length).toBeGreaterThanOrEqual(15); expect(GEAR_MODELS.length).toBeLessThanOrEqual(18);
    expect(new Set(GEAR_MODELS.map((m) => m.key)).size).toBe(GEAR_MODELS.length);
  });
  it("cover every item in the seeded catalogue", () => {
    expect(CATALOGUE.filter((c) => !gearModelFor(c[0])).map((c) => c[0])).toEqual([]);
  });
  it("use every model at least once", () => {
    const used = new Set(CATALOGUE.map((c) => imageKeyFor(c[0])));
    expect(GEAR_MODELS.filter((m) => !used.has(m.key)).map((m) => m.key)).toEqual([]);
  });
  it("match sensibly", () => {
    expect(imageKeyFor("Sony 85mm f/1.4")).toBe("lens-prime");
    expect(imageKeyFor("Sony 24-70mm f/2.8 GM II")).toBe("lens-zoom-standard");
    expect(imageKeyFor("DJI RS 3 Pro")).toBe("gimbal-3-axis");
    expect(imageKeyFor("Rode Wireless PRO")).toBe("mic-wireless-kit");
    expect(imageKeyFor("Mystery box")).toBeNull();
  });
  it("document a prompt for every key", () => {
    const doc = readFileSync("docs/gear-image-prompts.md", "utf8");
    for (const m of GEAR_MODELS) { expect(doc).toContain(`\`${m.key}\``); expect(doc).toContain(m.subject); }
    expect(doc).toContain("#00FF00"); expect(doc).toContain("falls from the upper left"); expect(doc).toContain("No brand logos");
  });
});

describe("which picture an item gets", () => {
  const lens = { name: "Sony 85mm f/1.4", category: "LENS", imageKey: "lens-prime" };
  it("prefers a photo the admin uploaded", () => {
    const g = getGearImage({ ...lens, catalogImagePath: "houses/h/items/i/photo.webp" }, manifest);
    expect(g).toMatchObject({ kind: "uploaded" });
    expect((g as { src: string }).src).toMatch(/gear-public\/houses\/h\/items\/i\/photo\.webp$/);
  });
  it("then the keyed product shot, with its real size", () => {
    const g = getGearImage(lens, manifest);
    expect(g).toMatchObject({ kind: "generated", key: "lens-prime", full: { width: 1600, height: 1000 }, small: { width: 640, height: 400 } });
    if (g.kind === "generated") expect(g.src.avif640).toBe("/assets/gear/lens-prime-640.avif");
  });
  it("then a drawing of that kind of gear, never nothing", () => {
    expect(getGearImage({ ...lens, imageKey: "not-generated-yet" }, manifest)).toMatchObject({ kind: "drawing", drawing: "lens" });
    expect(getGearImage({ name: "Mystery", category: "CAMERA" }, manifest)).toMatchObject({ kind: "drawing", drawing: "camera" });
    expect(getGearImage({ name: "Odd thing", category: "WIDGETS" }, manifest)).toMatchObject({ kind: "drawing", drawing: "grip" });
  });
  it("gives every seeded item an answer, with zero generated files", () => {
    for (const c of CATALOGUE) {
      const g = getGearImage({ name: c[0], category: c[1], imageKey: imageKeyFor(c[0]) }, {});
      expect(g.kind).toBe("drawing"); expect(g.alt).toBe(c[0]);
    }
  });
  it("draws grip for cages, matte boxes and tripods", () => { for (const n of ["Tilta Camera Cage for FX3", "SmallRig Matte Box Kit", "Manfrotto Nitrotech 612 Tripod"]) expect(drawingFor("CAMERA", n)).toBe("grip"); });
});
