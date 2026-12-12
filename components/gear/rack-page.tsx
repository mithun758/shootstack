import { Suspense } from "react";
import { rackModels } from "@/lib/db/gear-rack";
import { BRANDS } from "@/lib/gear-catalogue";
import { categoryBySlug, filterModels, type RackFilters } from "@/lib/gear-rack";
import { FilterBar } from "./filter-bar";
import { RackGrid } from "./rack-grid";
import { Lines } from "@/components/motion/reveal";

type Sp = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const dateKey = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const int = (v: string | undefined) => (v && /^\d{1,7}$/.test(v) ? Number(v) : undefined);

export function readFilters(sp: Sp, category: string | null): RackFilters & { range: { from: string; to: string } | null } {
  const from = dateKey(one(sp.from)), to = dateKey(one(sp.to));
  const range = from && to && to > from ? { from, to } : null;
  return { category: category ?? undefined, brand: one(sp.brand), q: one(sp.q), min: int(one(sp.min)), max: int(one(sp.max)), stock: one(sp.stock) === "1", from: range?.from, to: range?.to, range };
}

/** "The rack." with its filters and grid. One component serves /gear and /gear/[category]. */
export async function RackPage({ sp, category }: { sp: Sp; category: string | null }) {
  const f = readFilters(sp, category);
  const all = await rackModels(f.range);
  const shown = filterModels(all, f) as typeof all;
  const units = shown.reduce((n, m) => n + (f.range ? m.free : m.total), 0);
  const cat = category ? categoryBySlug(category) : null;
  return (
    <>
      <div className="mono mb-6 flex flex-wrap items-center gap-x-4 border-b border-line pb-3 text-fg-muted"><span className="text-accent">GEAR</span>{cat && <span>{cat.label.toUpperCase()}</span>}</div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
        <h1 className="display-xl" aria-label="The rack."><Lines lines={[cat ? cat.label : "The rack."]} /></h1>
        <p className="mono tnum text-fg-muted" data-rack-count>{shown.length} {shown.length === 1 ? "MODEL" : "MODELS"} · {units} {units === 1 ? "UNIT" : "UNITS"} {f.range ? "FREE FOR YOUR DATES" : "AVAILABLE"}</p>
      </div>
      <Suspense fallback={null}><FilterBar brands={BRANDS} category={category} /></Suspense>
      <div className="mt-10"><RackGrid models={shown} range={f.range} /></div>
    </>
  );
}
