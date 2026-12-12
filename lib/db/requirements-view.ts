import "server-only";
import { db } from "./client";
import type { StoredRequirements } from "./requirements-kit";
import { summarise, type Entered } from "@/lib/domain/requirements";
import { requirementRows, type RequirementRow } from "@/lib/requirements-view";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { listReservations } from "./reservations";
import { bookingWindow } from "@/lib/domain/pricing";
import { IST } from "@/lib/domain/time";

export interface RequirementsView {
  briefId: string; rows: RequirementRow[]; summary: string; editable: boolean; overCapPaise: number; pickupNote: string;
  fixes: { fromName: string; toName: string; savingPaise: number }[]; notStocked: { name: string; qty: number; alternatives: string[] }[]; values: Record<string, string | undefined>;
}
const label = (t: string | null) => (t && t in SHOOT_TYPE_LABEL ? SHOOT_TYPE_LABEL[t as keyof typeof SHOOT_TYPE_LABEL] : t === "custom" || !t ? "Custom" : t);

export async function requirementsView(brief: { id: string; resolved: unknown; entered: unknown }, editable: boolean): Promise<RequirementsView | null> {
  const stored = brief.resolved as StoredRequirements | null;
  if (!stored?.resolved) return null;
  const e = (brief.entered ?? {}) as Entered;
  const ids = stored.build.fixes.flatMap((f) => [f.fromId, f.toId]);
  const names = ids.length ? new Map((await db.item.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((i) => [i.id, i.name])) : new Map<string, string>();
  const r = stored.resolved;
  // Requested gear this house does not stock: said out loud, with the closest things it does have.
  const mustMissing = stored.build.missing.filter((m) => m.must);
  const inKit = mustMissing.length ? await db.bookingItem.findMany({ where: { booking: { briefId: brief.id } }, select: { itemId: true } }) : [];
  const stock = mustMissing.length ? await db.item.findMany({ where: { houseId: stored.build.houseId, status: "AVAILABLE", id: { notIn: inKit.map((x) => x.itemId) }, category: { in: mustMissing.map((m) => m.category) } }, select: { name: true, category: true, dayRateInrPaise: true }, orderBy: { dayRateInrPaise: "asc" } }) : [];
  const { modelByKey } = await import("@/lib/gear-catalogue");
  const notStocked = mustMissing.map((m) => ({ name: (m.modelKey && modelByKey(m.modelKey)?.name) || m.category.toLowerCase(), qty: m.qty, alternatives: stock.filter((s) => s.category === m.category).slice(0, 3).map((s) => s.name) }));
  return {
    briefId: brief.id, rows: requirementRows(r, label), summary: summarise(r, label(r.shootType.value)), editable,
    notStocked, overCapPaise: stored.build.overCapPaise, pickupNote: stored.build.pickupNote,
    fixes: stored.build.fixes.map((f) => ({ fromName: names.get(f.fromId) ?? "an item", toName: names.get(f.toId) ?? "an item", savingPaise: f.savingPaise })),
    values: { shootType: e.shootType ?? undefined, pickup: e.dates?.pickup, return: e.dates?.return, days: e.days ? String(e.days) : undefined, city: e.city ?? undefined, setting: e.setting ?? undefined, budget: e.budgetPaise ? String(Math.round(e.budgetPaise / 100)) : undefined, crew: e.crew ? String(e.crew) : undefined, deliverableKind: e.deliverableKind ?? undefined, resolution: e.resolution ?? undefined },
  };
}

export interface LineAvailability { nextFree: string | null; alternatives: { id: string; name: string }[] }

/** Which lines of a kit are already booked for the dates on the order, with when each is next free and what else is free now. */
export async function lineAvailability(args: { houseId: string; bufferHours: number; pickupAt: Date | null; returnAt: Date | null; lines: { itemId: string; category: string }[] }): Promise<Record<string, LineAvailability>> {
  if (!args.pickupAt || !args.returnAt || args.lines.length === 0) return {};
  const stock = await db.item.findMany({ where: { houseId: args.houseId, status: "AVAILABLE" }, select: { id: true, name: true, category: true, dayRateInrPaise: true } });
  const rows = await listReservations(db, { itemIds: stock.map((s) => s.id), from: new Date(args.pickupAt.getTime() - 86_400_000), to: new Date(args.returnAt.getTime() + 2 * 86_400_000) });
  const buf = args.bufferHours * 3_600_000;
  const busy = new Map<string, Date>();
  for (const r of rows) if (r.start.getTime() < args.returnAt.getTime() + buf && r.end.getTime() > args.pickupAt.getTime()) { const cur = busy.get(r.itemId); if (!cur || r.end > cur) busy.set(r.itemId, r.end); }
  const inKit = new Set(args.lines.map((l) => l.itemId));
  const out: Record<string, LineAvailability> = {};
  for (const l of args.lines) {
    const until = busy.get(l.itemId); if (!until) continue;
    out[l.itemId] = { nextFree: IST.dateKey(until), alternatives: stock.filter((s) => s.category === l.category && !busy.has(s.id) && !inKit.has(s.id)).sort((a, b) => a.dayRateInrPaise - b.dayRateInrPaise || a.name.localeCompare(b.name)).slice(0, 3).map((s) => ({ id: s.id, name: s.name })) };
  }
  void bookingWindow;
  return out;
}
