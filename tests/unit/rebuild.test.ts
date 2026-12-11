import { describe, expect, it } from "vitest";
import { planRebuild, type RebuildCandidate, type RebuildLine } from "@/lib/domain/rebuild";

const c = (id: string, category: string, rate: number, name = id): RebuildCandidate => ({ id, category, dayRatePaise: rate, name });
const pool = [c("l1", "LENS", 300), c("l2", "LENS", 200), c("l3", "LENS", 500), c("k1", "LIGHTING", 100), c("k2", "LIGHTING", 150), c("c1", "CAMERA", 900)];
const line = (itemId: string, category: string, lineStatus: string, available = true): RebuildLine => ({ itemId, category, lineStatus, available });

describe("rebuilding after a rejection", () => {
  it("keeps everything that is still free", () => {
    expect(planRebuild([line("l1", "LENS", "REQUESTED"), line("k1", "LIGHTING", "REQUESTED")], pool, "rebuild")).toEqual({ itemIds: ["l1", "k1"], unmatched: [] });
  });
  it("swaps what is no longer free for the cheapest alternative of the same kind", () => {
    expect(planRebuild([line("l1", "LENS", "REQUESTED", false), line("k1", "LIGHTING", "REQUESTED")], pool, "rebuild")).toEqual({ itemIds: ["l2", "k1"], unmatched: [] });
  });
  it("never picks the same item twice", () => {
    const r = planRebuild([line("l1", "LENS", "REQUESTED", false), line("l2", "LENS", "REQUESTED", false)], pool, "rebuild");
    expect(r).toEqual({ itemIds: ["l3"], unmatched: ["l2"] }); // l1 and l2 are both gone; only l3 is left, so only one can be replaced
  });
  it("reports a line with no alternative", () => {
    expect(planRebuild([line("c1", "CAMERA", "REQUESTED", false)], pool, "rebuild")).toEqual({ itemIds: [], unmatched: ["c1"] });
  });
});

describe("swapping after a partial approval", () => {
  const lines = [line("l1", "LENS", "APPROVED"), line("k1", "LIGHTING", "REJECTED"), line("l3", "LENS", "REJECTED")];
  it("replaces only the lines that were turned down", () => {
    const r = planRebuild(lines, pool, "swap");
    expect(r.unmatched).toEqual([]);
    expect(r.itemIds).toHaveLength(2);
  });
  it("never offers back what was just turned down", () => { expect(planRebuild(lines, pool, "swap").itemIds).not.toContain("k1"); expect(planRebuild(lines, pool, "swap").itemIds).not.toContain("l3"); });
  it("offers a lens for a lens and a light for a light", () => {
    const r = planRebuild(lines, pool, "swap");
    expect(r.itemIds[0]).toBe("k2"); expect(["l1", "l2"]).toContain(r.itemIds[1]);
  });
  it("does nothing when nothing was turned down", () => { expect(planRebuild([line("l1", "LENS", "APPROVED")], pool, "swap")).toEqual({ itemIds: [], unmatched: [] }); });
});
