import { swapOptions } from "./auto-kit";

export interface RebuildLine { itemId: string; category: string; lineStatus: string; available: boolean }
export interface RebuildCandidate { id: string; category: string; dayRatePaise: number; name: string }

/**
 * Picking up after a house said no, in two ways.
 *  - "rebuild": the whole order was turned down. Keep each item that is still free, and swap any that is not.
 *  - "swap": part of it was approved. Only the lines that were turned down are replaced, each by something similar.
 * Never the same item twice, and never an item that has just been turned down. Lines with no alternative are reported, not hidden.
 */
export function planRebuild(lines: RebuildLine[], pool: RebuildCandidate[], mode: "rebuild" | "swap"): { itemIds: string[]; unmatched: string[] } {
  const chosen: string[] = [];
  const unmatched: string[] = [];
  // Never offer back what was turned down, or what is no longer free: those are the very reason for the swap.
  const turnedDown = new Set(lines.filter((l) => l.lineStatus === "REJECTED" || !l.available).map((l) => l.itemId));
  const subjects = mode === "swap" ? lines.filter((l) => l.lineStatus === "REJECTED") : lines;
  for (const l of subjects) {
    const keep = mode === "rebuild" && l.available && !chosen.includes(l.itemId);
    if (keep) { chosen.push(l.itemId); continue; }
    const current: RebuildCandidate = pool.find((p) => p.id === l.itemId) ?? { id: l.itemId, category: l.category, dayRatePaise: 0, name: "" };
    const alt = swapOptions(current, pool, chosen).find((o) => !turnedDown.has(o.id));
    if (alt) chosen.push(alt.id); else unmatched.push(l.itemId);
  }
  return { itemIds: chosen, unmatched };
}
