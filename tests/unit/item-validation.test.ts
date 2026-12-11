import { describe, expect, it } from "vitest";
import { itemFormSchema, parseRupeesToPaise } from "@/lib/validation/item";

const base = { name: "Sony FX3", category: "CAMERA", serial: "CAM-1", value: "3,95,000", dayRate: "6500", depositType: "PERCENT_OF_VALUE", depositAmount: "25", components: "Body\nBattery\n\nCharger ", status: "AVAILABLE" };

describe("parseRupeesToPaise", () => {
  it("handles Indian grouping and paise without float drift", () => {
    expect(parseRupeesToPaise("3,95,000")).toBe(39500000);
    expect(parseRupeesToPaise("₹19.99")).toBe(1999);
    expect(parseRupeesToPaise("19.9")).toBe(1990);
    expect(parseRupeesToPaise("0.1")).toBe(10);
  });
  it("rejects junk", () => {
    for (const bad of ["", "abc", "12.345", "-5", "1e3"]) expect(parseRupeesToPaise(bad)).toBeNull();
  });
});

describe("itemFormSchema", () => {
  it("parses a valid item into paise and a clean component list", () => {
    const r = itemFormSchema.parse(base);
    expect(r).toMatchObject({ value: 39500000, dayRate: 650000, depositAmount: 25, components: ["Body", "Battery", "Charger"] });
  });
  it("converts a fixed deposit to paise", () => {
    expect(itemFormSchema.parse({ ...base, depositType: "FIXED", depositAmount: "5,000" }).depositAmount).toBe(500000);
  });
  it("rejects a fixed deposit above the item's value", () => {
    const r = itemFormSchema.safeParse({ ...base, value: "1000", depositType: "FIXED", depositAmount: "2000" });
    expect(r.success).toBe(false);
  });
  it("rejects bad percentages", () => {
    for (const p of ["0", "101", "12.5", "abc"]) expect(itemFormSchema.safeParse({ ...base, depositAmount: p }).success).toBe(false);
  });
  it("requires at least one component and a known category", () => {
    expect(itemFormSchema.safeParse({ ...base, components: "\n \n" }).success).toBe(false);
    expect(itemFormSchema.safeParse({ ...base, category: "DRONE" }).success).toBe(false);
  });
  it("gives plain-language messages", () => {
    const r = itemFormSchema.safeParse({ ...base, name: "", value: "abc" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.message)).toEqual(expect.arrayContaining(["Enter the item name"]));
  });
});
