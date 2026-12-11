import { describe, expect, it } from "vitest";
import { canRespond, canSettle, totalPaise, validateConcern, validateResponse, validateSettlement, type ConcernLine } from "@/lib/domain/concern";

const line = (over: Partial<ConcernLine> = {}): ConcernLine => ({ itemId: "i1", description: "Scratch across the front element", amountPaise: 200000, evidencePaths: ["p1.jpg"], ...over });
const opts = { heldPaise: 2500000, damagedItemIds: ["i1", "i2"] };
const msg = (r: { ok: boolean; message?: string }) => (r.ok ? "ok" : r.message);

describe("validateConcern", () => {
  it("accepts an itemised, evidenced deduction within the deposit", () => expect(validateConcern([line()], opts)).toEqual({ ok: true }));
  it("accepts several items that add up", () => expect(validateConcern([line(), line({ itemId: "i2", amountPaise: 300000 })], opts)).toEqual({ ok: true }));
  it("only for items that came back damaged", () => expect(msg(validateConcern([line({ itemId: "i9" })], opts))).toBe("A concern can only be raised for an item that was returned damaged."));
  it("needs evidence on every line", () => expect(msg(validateConcern([line({ evidencePaths: [] })], opts))).toBe("Attach at least one photo as evidence for each item."));
  it("needs a real description and a positive whole amount", () => {
    expect(msg(validateConcern([line({ description: " ok " })], opts))).toContain("Describe what you found");
    for (const amountPaise of [0, -100, 1999.5]) expect(msg(validateConcern([line({ amountPaise })], opts))).toBe("Enter an amount more than ₹0 for each item.");
  });
  it("never takes more than the deposit held, and says by how much", () => {
    expect(msg(validateConcern([line({ amountPaise: 2500001 })], opts))).toBe("The deductions come to ₹25,000.01, which is more than the deposit held (₹25,000).");
    expect(msg(validateConcern([line({ amountPaise: 2000000 }), line({ itemId: "i2", amountPaise: 600000 })], opts))).toContain("more than the deposit held");
    expect(validateConcern([line({ amountPaise: 2500000 })], opts)).toEqual({ ok: true }); // exactly all of it is allowed
  });
  it("is not empty, and lists an item once", () => {
    expect(msg(validateConcern([], opts))).toBe("Add at least one item to the concern.");
    expect(msg(validateConcern([line(), line()], opts))).toContain("Each item can appear once");
  });
  it("limits evidence per line", () => expect(msg(validateConcern([line({ evidencePaths: Array.from({ length: 9 }, (_, i) => `p${i}`) })], opts))).toContain("up to 8 photos"));
});

describe("validateSettlement", () => {
  const original = [line(), line({ itemId: "i2", amountPaise: 300000 })];
  it("allows the same or less, and reports the total", () => {
    expect(validateSettlement(original, [{ itemId: "i1", amountPaise: 200000 }, { itemId: "i2", amountPaise: 300000 }])).toEqual({ ok: true, totalPaise: 500000 });
    expect(validateSettlement(original, [{ itemId: "i1", amountPaise: 150000 }, { itemId: "i2", amountPaise: 0 }])).toEqual({ ok: true, totalPaise: 150000 });
  });
  it("never more than was raised", () => expect(msg(validateSettlement(original, [{ itemId: "i1", amountPaise: 200001 }, { itemId: "i2", amountPaise: 0 }]))).toBe("You cannot take more than you raised (₹2,000)."));
  it("covers every item and only those", () => {
    expect(msg(validateSettlement(original, [{ itemId: "i1", amountPaise: 1 }]))).toBe("Settle every item on the concern.");
    expect(msg(validateSettlement(original, [{ itemId: "i1", amountPaise: 1 }, { itemId: "zz", amountPaise: 1 }]))).toBe("That item is not on this concern.");
  });
  it("rejects fractions and negatives", () => {
    for (const amountPaise of [-1, 10.5]) expect(validateSettlement(original, [{ itemId: "i1", amountPaise }, { itemId: "i2", amountPaise: 0 }]).ok).toBe(false);
  });
});

describe("the creator's one response", () => {
  it("needs words and at most four photos", () => {
    expect(validateResponse({ text: "That mark was there at pickup", photoPaths: [] })).toEqual({ ok: true });
    expect(msg(validateResponse({ text: "no", photoPaths: [] }))).toContain("Tell us your side");
    expect(msg(validateResponse({ text: "x".repeat(1001), photoPaths: [] }))).toContain("under 1,000");
    expect(msg(validateResponse({ text: "valid text", photoPaths: ["a", "b", "c", "d", "e"] }))).toContain("up to 4 photos");
  });
  it("is allowed only while the concern is open", () => {
    expect(canRespond("OPEN")).toBe(true);
    expect(canRespond("CREATOR_RESPONDED")).toBe(false);
    expect(canRespond("SETTLED")).toBe(false);
    expect(canSettle("OPEN")).toBe(true);
    expect(canSettle("CREATOR_RESPONDED")).toBe(true);
    expect(canSettle("SETTLED")).toBe(false);
  });
  it("totals lines", () => expect(totalPaise([{ amountPaise: 1 }, { amountPaise: 2 }])).toBe(3));
});
