import { suggestKit, type Candidate, type TemplateLine } from "./kit";
import type { Extracted } from "./brief-extract";

export interface KitCandidate extends Candidate { dayRatePaise: number }

/** Names we would reach for first when the brief says the light is poor. Matched by substring, in order. */
const LOW_LIGHT_CAMERAS = ["A7S III"];

/**
 * A kit from a brief: the shoot type's template, with the camera chosen for the light the brief describes.
 * Pure, so the same brief and the same stock always give the same kit.
 */
export function autoKit(lines: TemplateLine[], items: KitCandidate[], brief: Pick<Extracted, "light">) {
  const base = suggestKit(lines, items);
  if (brief.light !== "Low light") return base;
  const picked = new Set(base.pickedIds);
  const camera = items.filter((i) => i.category === "CAMERA" && i.status === "AVAILABLE").find((i) => LOW_LIGHT_CAMERAS.some((n) => i.name.includes(n)));
  if (!camera || picked.has(camera.id)) return base;
  const firstCamera = base.pickedIds.find((id) => items.find((i) => i.id === id)?.category === "CAMERA");
  return { ...base, pickedIds: base.pickedIds.map((id) => (id === firstCamera ? camera.id : id)) };
}

/** Which house can cover the most of a kit; ties go to the first by name. */
export function bestHouse<T extends { name: string; missing: number }>(houses: T[]): T | null {
  return [...houses].sort((a, b) => a.missing - b.missing || a.name.localeCompare(b.name))[0] ?? null;
}

/** Other items of the same category from the same house, cheapest day rate first, to swap one in for another. */
export function swapOptions<T extends { id: string; category: string; dayRatePaise: number; name: string }>(current: T, pool: T[], inKit: string[]): T[] {
  return pool.filter((i) => i.category === current.category && i.id !== current.id && !inKit.includes(i.id)).sort((a, b) => a.dayRatePaise - b.dayRatePaise || a.name.localeCompare(b.name));
}
