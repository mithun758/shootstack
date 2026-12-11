import { describe, expect, it } from "vitest";
import { extractBrief } from "@/lib/domain/brief-extract";
import { autoKit, bestHouse, swapOptions, type KitCandidate } from "@/lib/domain/auto-kit";
import { DEMO_BRIEFS } from "@/prisma/demo-world";

const brief = (id: string) => DEMO_BRIEFS.find((b) => b.id === id)!.text;

describe("reading a brief", () => {
  it("reads the product brief", () => {
    expect(extractBrief(brief("product"))).toEqual({
      shootType: "product", days: 2, location: "Studio, Indiranagar, Bengaluru", light: "Studio lighting",
      deliverables: ["3 reels, 30 seconds each", "12 hero stills for the product page", "1 unboxing video"],
    });
  });
  it("reads the interview brief", () => {
    expect(extractBrief(brief("interview"))).toMatchObject({ shootType: "interview", days: 1, location: "Bengaluru", light: "Natural light", deliverables: ["1 long-form YouTube video", "4 cutdowns for Instagram"] });
  });
  it("reads the travel vlog brief", () => {
    expect(extractBrief(brief("travel vlog"))).toMatchObject({ shootType: "travel vlog", days: 3, location: "Coorg", light: "Golden hour", deliverables: ["1 YouTube vlog", "3 reels", "2 shorts"] });
  });
  it("reads the food brief", () => {
    expect(extractBrief(brief("food"))).toMatchObject({ shootType: "food", days: 1, location: "Bengaluru", light: "Low light", deliverables: ["8 plated dish stills", "2 reels showing the cooking", "1 menu video"] });
  });
  it("is deterministic", () => { for (const b of DEMO_BRIEFS) expect(extractBrief(b.text)).toEqual(extractBrief(b.text)); });
  it("says nothing rather than guess", () => {
    expect(extractBrief("Hi! Can we talk next week about something fun?")).toEqual({ shootType: null, days: null, location: null, light: null, deliverables: [] });
    expect(extractBrief("")).toEqual({ shootType: null, days: null, location: null, light: null, deliverables: [] });
  });
  it("reads days written as words, hyphenated or plural, and ignores absurd ones", () => {
    expect(extractBrief("a two-day shoot").days).toBe(2);
    expect(extractBrief("over 4 days").days).toBe(4);
    expect(extractBrief("Shoot days: 3").days).toBe(3);
    expect(extractBrief("a 40-day campaign").days).toBeNull();
  });
  it("normalises Bangalore to Bengaluru", () => { expect(extractBrief("shoot in Bangalore").location).toBe("Bengaluru"); });
  it("prefers a labelled location over a city name elsewhere", () => { expect(extractBrief("Mumbai agency.\nLocation: Hampi ruins").location).toBe("Hampi ruins"); });
  it("caps deliverables at five", () => { expect(extractBrief("Deliverables: 1 reel, 2 reels, 3 reels, 4 reels, 5 reels, 6 reels, 7 reels").deliverables).toHaveLength(5); });
});

const cand = (id: string, category: string, name: string, rate = 100_000): KitCandidate => ({ id, category, name, status: "AVAILABLE", dayRatePaise: rate });
describe("a kit from a brief", () => {
  const stock = [cand("c70", "CAMERA", "Canon C70"), cand("a7s", "CAMERA", "Sony A7S III"), cand("l1", "LENS", "35mm"), cand("l2", "LENS", "85mm"), cand("k1", "LIGHTING", "Key"), cand("k2", "LIGHTING", "Fill")];
  const lines = [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 2 }, { category: "LIGHTING", qty: 1 }];
  // picks are alphabetical within a category
  it("follows the template", () => { expect(autoKit(lines, stock, { light: "Natural light" }).pickedIds.sort()).toEqual(["c70", "k2", "l1", "l2"].sort()); });
  it("reaches for the low-light camera when the brief is dark", () => {
    const k = autoKit(lines, stock, { light: "Low light" });
    expect(k.pickedIds).toContain("a7s"); expect(k.pickedIds).not.toContain("c70"); expect(k.pickedIds).toHaveLength(4);
  });
  it("reports what the house cannot cover", () => { expect(autoKit([{ category: "GIMBAL", qty: 1 }], stock, { light: null }).missing).toEqual([{ category: "GIMBAL", qty: 1 }]); });
  it("picks the house that covers the most, then the first by name", () => {
    expect(bestHouse([{ name: "B", missing: 0 }, { name: "A", missing: 1 }])!.name).toBe("B");
    expect(bestHouse([{ name: "B", missing: 1 }, { name: "A", missing: 1 }])!.name).toBe("A");
    expect(bestHouse([])).toBeNull();
  });
  it("offers swaps in the same category, cheapest first, never what is already in the kit", () => {
    const pool = [cand("a", "LENS", "A", 300), cand("b", "LENS", "B", 100), cand("c", "LENS", "C", 200), cand("d", "CAMERA", "D", 50)];
    expect(swapOptions(pool[0], pool, ["c"]).map((i) => i.id)).toEqual(["b"]);
    expect(swapOptions(pool[0], pool, []).map((i) => i.id)).toEqual(["b", "c"]);
  });
});
