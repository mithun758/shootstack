import type { WantedItem } from "./requirements";

export interface Stock { id: string; name: string; category: string; modelKey: string | null; status: string; dayRatePaise: number }
export interface BuildInput {
  /** What to build, in order. `must` lines are what the customer asked for: always in, never swapped on their own. */
  wanted: (WantedItem & { must: boolean })[];
  stock: Stock[];
  days: number;
  /** Items already booked over the customer's dates, with the first date each is free again (YYYY-MM-DD). */
  busy: Record<string, string>;
  capPaise: number | null;
  /** Prefer these ids for a free camera, e.g. when the brief says low light. Only used when the line was not asked for by name. */
  prefer?: string[];
  /** Lines already in the kit that the customer put there (kept as they are, and counted against what is wanted). */
  keep?: string[];
}
export interface Swap { fromId: string; toId: string; savingPaise: number }
export interface KitLine {
  itemId: string; must: boolean;
  /** Set when the item is booked for the dates: when it is next free, and the closest free alternatives (cheapest first). */
  unavailable: null | { nextFree: string | null; alternatives: string[] };
}
export interface BuildResult {
  lines: KitLine[];
  /** Lines the house cannot cover at all (no unit of that kind in stock). */
  missing: { category: string; qty: number; modelKey?: string; must: boolean }[];
  rentalPaise: number;
  overCapPaise: number;
  /** Cheapest swaps that would bring it under the cap. Empty when it is already under or nothing helps. */
  fixes: Swap[];
}

const bookable = (s: Stock) => s.status === "AVAILABLE";
const byName = (a: Stock, b: Stock) => a.name.localeCompare(b.name);
const same = (w: WantedItem) => (s: Stock) => (w.modelKey ? s.modelKey === w.modelKey : s.category === w.category);

/**
 * A kit from what the customer needs. Pure.
 *  - Requested items are must-include. If every unit is booked for the dates the line stays, marked unavailable, with the
 *    nearest free date and the closest alternatives; it is never dropped silently.
 *  - A budget cap is met by swapping the lines the customer did not ask for to cheaper units. If it still cannot be met,
 *    the overshoot is reported with the cheapest swaps that would fix it (including ones for requested items, as suggestions).
 */
export function buildKit(i: BuildInput): BuildResult {
  const stock = i.stock.filter(bookable);
  const free = (s: Stock) => !(s.id in i.busy);
  const taken = new Set<string>();
  const lines: KitLine[] = [];
  const missing: BuildResult["missing"] = [];
  const prefer = new Set(i.prefer ?? []);

  // Lines the customer already chose stay, and count towards what was asked for.
  const wanted = i.wanted.map((w) => ({ ...w }));
  for (const id of i.keep ?? []) {
    const st = i.stock.find((x) => x.id === id); if (!st) continue;
    taken.add(id);
    lines.push({ itemId: id, must: true, unavailable: id in i.busy ? { nextFree: i.busy[id] ?? null, alternatives: [] } : null });
    const w = wanted.find((x) => x.qty > 0 && (x.modelKey ? x.modelKey === st.modelKey : x.category === st.category)); if (w) w.qty -= 1;
  }
  // Requested lines first, so a template line can never take a unit the customer asked for.
  const order = wanted.filter((w) => w.qty > 0).sort((a, b) => Number(b.must) - Number(a.must));
  for (const w of order) {
    let need = w.qty;
    const pool = stock.filter(same(w)).filter((s) => !taken.has(s.id));
    const ranked = [...pool.filter(free).sort((a, b) => Number(prefer.has(b.id)) * (w.modelKey ? 0 : 1) - Number(prefer.has(a.id)) * (w.modelKey ? 0 : 1) || byName(a, b)), ...pool.filter((s) => !free(s)).sort((a, b) => (i.busy[a.id] ?? "").localeCompare(i.busy[b.id] ?? "") || byName(a, b))];
    for (const s of ranked) {
      if (need === 0) break;
      if (!free(s) && !w.must) continue; // a template line never takes a booked unit; it just comes up short
      taken.add(s.id); need--;
      if (free(s)) lines.push({ itemId: s.id, must: w.must, unavailable: null });
      else {
        const alts = stock.filter((x) => x.category === s.category && free(x) && !taken.has(x.id) && x.id !== s.id).sort((a, b) => a.dayRatePaise - b.dayRatePaise || byName(a, b)).slice(0, 3).map((x) => x.id);
        lines.push({ itemId: s.id, must: true, unavailable: { nextFree: i.busy[s.id] ?? null, alternatives: alts } });
      }
    }
    if (need > 0) missing.push({ category: w.category, qty: need, modelKey: w.modelKey, must: w.must });
  }

  const byId = new Map(i.stock.map((s) => [s.id, s]));
  const rate = (id: string) => byId.get(id)?.dayRatePaise ?? 0;
  const total = () => lines.reduce((n, l) => n + rate(l.itemId) * i.days, 0);

  const cheaper = (l: KitLine): Stock | null => {
    const cur = byId.get(l.itemId); if (!cur) return null;
    return stock.filter((s) => s.category === cur.category && free(s) && !lines.some((x) => x.itemId === s.id) && s.dayRatePaise < cur.dayRatePaise).sort((a, b) => a.dayRatePaise - b.dayRatePaise || byName(a, b))[0] ?? null;
  };
  if (i.capPaise !== null) {
    // Swap unrequested lines to cheaper units, biggest saving first, until under the cap.
    while (total() > i.capPaise) {
      const opts = lines.filter((l) => !l.must && !l.unavailable).map((l) => ({ l, to: cheaper(l) })).filter((o) => o.to).sort((a, b) => (rate(b.l.itemId) - b.to!.dayRatePaise) - (rate(a.l.itemId) - a.to!.dayRatePaise));
      const best = opts[0]; if (!best) break;
      best.l.itemId = best.to!.id;
    }
  }
  const rentalPaise = total();
  const overCapPaise = i.capPaise !== null ? Math.max(0, rentalPaise - i.capPaise) : 0;
  const fixes: Swap[] = [];
  if (overCapPaise > 0) {
    // What would fix it: the biggest savings available on any line (requested ones too, as suggestions the customer can take or leave).
    const all = lines.map((l) => ({ l, to: cheaper(l) })).filter((o) => o.to).map((o) => ({ fromId: o.l.itemId, toId: o.to!.id, savingPaise: (rate(o.l.itemId) - o.to!.dayRatePaise) * i.days })).sort((a, b) => b.savingPaise - a.savingPaise);
    let left = overCapPaise;
    for (const f of all) { if (left <= 0) break; fixes.push(f); left -= f.savingPaise; }
  }
  return { lines, missing, rentalPaise, overCapPaise, fixes };
}
