import { GEAR_CATALOGUE, modelKeyFor } from "./gear-catalogue";
import type { GearDrawing } from "./gear-models";
import { DEMO_KITS } from "@/prisma/demo-world";

/** The rack's categories. A slug in the address, a label for people, and which drawing family it covers. */
export const RACK_CATEGORIES: { slug: string; label: string; drawing: GearDrawing }[] = [
  { slug: "cameras", label: "Cameras", drawing: "camera" }, { slug: "lenses", label: "Lenses", drawing: "lens" }, { slug: "lighting", label: "Lighting", drawing: "light" },
  { slug: "gimbals", label: "Gimbals", drawing: "gimbal" }, { slug: "audio", label: "Audio", drawing: "audio" }, { slug: "grip", label: "Grip", drawing: "grip" },
];
export const categoryBySlug = (slug: string) => RACK_CATEGORIES.find((c) => c.slug === slug) ?? null;
export const slugForDrawing = (d: GearDrawing) => RACK_CATEGORIES.find((c) => c.drawing === d)?.slug ?? "grip";

const MON = ["DEC"]; void MON;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const d = (k: string) => Number(k.slice(8, 10)), m = (k: string) => MONTHS[Number(k.slice(5, 7)) - 1];
/** "14–16 DEC", or "30 DEC – 2 JAN" across a month. */
export const rangeLabel = (from: string, to: string) => (from.slice(0, 7) === to.slice(0, 7) ? `${d(from)}–${d(to)} ${m(to)}` : `${d(from)} ${m(from)} – ${d(to)} ${m(to)}`);
export const dayLabel = (k: string) => `${d(k)} ${m(k)}`;

/**
 * The availability line under a model. With dates: "3 OF 4 FREE · 14–16 DEC", or "BOOKED · NEXT FREE 19 DEC". Without: how many are in stock now.
 * `free` counts units free for the dates; `total` counts units that can be booked at all (not retired, not under repair).
 */
export function availabilityLine(a: { total: number; free: number; nextFree: string | null; range: { from: string; to: string } | null }): string {
  if (a.total === 0) return "NONE IN STOCK";
  if (!a.range) return `${a.total} IN STOCK`;
  if (a.free > 0) return `${a.free} OF ${a.total} FREE · ${rangeLabel(a.range.from, a.range.to)}`;
  return a.nextFree ? `BOOKED · NEXT FREE ${dayLabel(a.nextFree)}` : "BOOKED FOR THOSE DATES";
}

/** Models that appear in the same demo kits as this one, most often first, then by name. At most `limit`. */
export function oftenWith(modelKey: string, limit = 3): string[] {
  const counts = new Map<string, number>();
  for (const kit of Object.values(DEMO_KITS)) {
    const keys = kit.items.map((n) => modelKeyFor(n)).filter((k): k is string => !!k);
    if (!keys.includes(modelKey)) continue;
    for (const k of keys) if (k !== modelKey) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([k]) => k);
}

export interface RackFilters { category?: string; brand?: string; q?: string; min?: number; max?: number; stock?: boolean; from?: string; to?: string }
export interface RackModel { modelKey: string; name: string; brand: string; slug: string; ratePaise: number; depositPaise: number; total: number; free: number; nextFree: string | null }

/** The filters applied to a list of models. Pure; the database only supplies the numbers. */
export function filterModels(models: RackModel[], f: RackFilters): RackModel[] {
  const q = f.q?.trim().toLowerCase();
  return models.filter((x) => (!f.category || x.slug === f.category) && (!f.brand || x.brand === f.brand) && (!q || x.name.toLowerCase().includes(q) || x.brand.toLowerCase().includes(q))
    && (f.min === undefined || x.ratePaise >= f.min * 100) && (f.max === undefined || x.ratePaise <= f.max * 100) && (!f.stock || (f.from && f.to ? x.free > 0 : x.total > 0)));
}

export const brandOf = (modelKey: string, name: string) => GEAR_CATALOGUE.find((g) => g.key === modelKey)?.brand ?? name.split(" ")[0];
