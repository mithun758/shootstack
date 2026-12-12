import "server-only";
import { db } from "./client";
import { listReservations } from "./reservations";
import { bookingWindow } from "@/lib/domain/pricing";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { IST, istDayStart } from "@/lib/domain/time";
import { GEAR_CATALOGUE, modelByKey } from "@/lib/gear-catalogue";
import { brandOf, slugForDrawing, type RackModel } from "@/lib/gear-rack";
import { drawingFor } from "@/lib/gear-models";
import { toResolved, type ImageRow, type ResolvedImage } from "@/lib/gear-image";

export interface RackEntry extends RackModel { category: string; images: ResolvedImage[]; itemId: string | null }

/** Every model the houses stock, with how many units can be booked and, for a date range, how many are free. Public data only. */
export async function rackModels(range: { from: string; to: string } | null): Promise<RackEntry[]> {
  const items = await db.item.findMany({ where: { status: { not: "RETIRED" } }, orderBy: { name: "asc" }, include: { house: { select: { bufferHours: true } } } });
  const busy = new Map<string, Date>(); // itemId → when it is free again
  if (range) {
    const w = bookingWindow(range.from, range.to, new Date(0));
    if (w.ok) {
      const rows = await listReservations(db, { itemIds: items.map((i) => i.id), from: new Date(w.pickupAt.getTime() - 86_400_000), to: new Date(w.returnAt.getTime() + 2 * 86_400_000) });
      const buf = new Map(items.map((i) => [i.id, i.house.bufferHours * 3_600_000]));
      for (const r of rows) if (r.start.getTime() < w.returnAt.getTime() + (buf.get(r.itemId) ?? 0) && r.end.getTime() > w.pickupAt.getTime()) { const c = busy.get(r.itemId); if (!c || r.end > c) busy.set(r.itemId, r.end); }
    }
  }
  const keyOf = (i: (typeof items)[number]) => i.modelKey ?? `item-${i.id.slice(0, 8)}`;
  const groups = new Map<string, typeof items>();
  for (const i of items) groups.set(keyOf(i), [...(groups.get(keyOf(i)) ?? []), i]);
  const imgs = await modelGalleries([...groups.keys()]);
  const out: RackEntry[] = [];
  for (const [key, units] of groups) {
    const first = units[0], bookable = units.filter((u) => u.status === "AVAILABLE");
    const free = bookable.filter((u) => !busy.has(u.id));
    const ends = bookable.filter((u) => busy.has(u.id)).map((u) => busy.get(u.id)!.getTime());
    const rate = Math.min(...units.map((u) => u.dayRateInrPaise));
    const cat = modelByKey(key);
    out.push({
      modelKey: key, name: cat?.name ?? first.name, brand: brandOf(key, first.name), category: first.category, slug: slugForDrawing(cat?.drawing ?? drawingFor(first.category, first.name)),
      ratePaise: rate, depositPaise: itemDepositPaise({ type: first.depositRuleType, amount: first.depositRuleAmount } as never, first.valueInrPaise),
      total: bookable.length, free: free.length, nextFree: free.length === 0 && ends.length ? IST.dateKey(new Date(Math.min(...ends))) : null,
      images: imgs[key] ?? [], itemId: free[0]?.id ?? bookable[0]?.id ?? null,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** The approved gallery of each model, cover first. */
export async function modelGalleries(keys: string[]): Promise<Record<string, ResolvedImage[]>> {
  if (!keys.length) return {};
  const rows = (await db.gearImage.findMany({ where: { status: "APPROVED", itemId: null, modelKey: { in: keys } }, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] })) as ImageRow[];
  const out: Record<string, ResolvedImage[]> = {};
  for (const r of rows) (out[r.modelKey] ??= []).push(toResolved(r, modelByKey(r.modelKey)?.name ?? r.modelKey));
  return out;
}

/** One model with its units, specs, and what the passports say about every unit of it. */
export async function modelDetail(modelKey: string, range: { from: string; to: string } | null) {
  const all = await rackModels(range);
  const entry = all.find((m) => m.modelKey === modelKey);
  if (!entry) return null;
  const units = await db.item.findMany({ where: { modelKey, status: { not: "RETIRED" } }, select: { id: true, components: true, valueInrPaise: true, status: true, houseId: true, dayRateInrPaise: true } });
  const quirks = units.length ? await db.passportEntry.findMany({ where: { itemId: { in: units.map((u) => u.id) }, kind: { in: ["DEFECT", "TIP"] } }, orderBy: { createdAt: "desc" }, take: 12, select: { kind: true, payload: true, createdAt: true } }) : [];
  const text = (p: unknown) => { const o = (p ?? {}) as Record<string, unknown>; return String(o.description ?? o.text ?? o.note ?? ""); };
  const notes = quirks.map((q) => ({ kind: q.kind as "DEFECT" | "TIP", text: text(q.payload), at: q.createdAt.toISOString() })).filter((n) => n.text);
  // The next 30 days: how many units are free each day.
  const from = IST.dateKey(new Date());
  const days: { key: string; free: number }[] = [];
  const ids = units.filter((u) => u.status === "AVAILABLE").map((u) => u.id);
  const res = ids.length ? await listReservations(db, { itemIds: ids, from: istDayStart(from), to: new Date(istDayStart(from).getTime() + 31 * 86_400_000) }) : [];
  for (let n = 0; n < 30; n++) {
    const s = istDayStart(from).getTime() + n * 86_400_000, e = s + 86_400_000;
    const taken = new Set(res.filter((r) => r.start.getTime() < e && r.end.getTime() > s).map((r) => r.itemId));
    days.push({ key: IST.dateKey(new Date(s + 3_600_000)), free: ids.length - taken.size });
  }
  const sample = await db.item.findFirst({ where: { modelKey, status: { not: "RETIRED" } }, select: { components: true, valueInrPaise: true } });
  return { entry, notes, days, components: sample?.components ?? [], unitCount: units.length, catalogue: GEAR_CATALOGUE.find((g) => g.key === modelKey) ?? null };
}
