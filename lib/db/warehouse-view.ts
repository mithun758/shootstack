import "server-only";
import { db } from "./client";
import { resolveGear } from "./gear-images";
import { slotOffer } from "./jobs";
import { qrSvg } from "@/lib/services/qr";
import type { ResolvedImage } from "@/lib/gear-image";
import type { SessionUser } from "@/lib/auth/session";

export interface PackingItem { lineId: string; name: string; category: string; image: ResolvedImage | null; picked: boolean }
export interface SubstitutionCard { id: string; fromName: string; toName: string; fromImage: ResolvedImage | null; toImage: ResolvedImage | null; fromCategory: string; toCategory: string; priceDiffPaise: number; depositDiffPaise: number }
export interface WarehouseView {
  packing: { done: number; total: number; items: PackingItem[] } | null;
  ready: { slot: string | null; code: string | null; qr: string | null; offer: { dayKey: string; slots: string[] } | null; location: string; items: string[] } | null;
  substitutions: SubstitutionCard[];
  handover: { done: number; total: number } | null;
  returned: { done: number; total: number } | null;
}

/** What the customer sees of the warehouse's work on their own order: packing, ready, a change to answer, counter and return counts. */
export async function warehouseView(user: SessionUser, b: { id: string; status: string; packedAt: Date | null; pickupSlot: Date | null; pickupCode: string | null; house: { pickupLocation: string } }): Promise<WarehouseView | null> {
  if (!["FUNDED", "PICKED_UP"].includes(b.status)) return null;
  const lines = await db.bookingItem.findMany({ where: { bookingId: b.id, lineStatus: "APPROVED" }, include: { item: { select: { id: true, name: true, category: true, modelKey: true } } }, orderBy: { item: { name: "asc" } } });
  if (!lines.length) return null;
  const [scans, hv, subs, imgs] = await Promise.all([
    db.pickScan.findMany({ where: { bookingItemId: { in: lines.map((l) => l.id) } }, select: { bookingItemId: true } }),
    db.handover.findMany({ where: { bookingItem: { bookingId: b.id } }, select: { type: true } }),
    db.substitution.findMany({ where: { bookingItemId: { in: lines.map((l) => l.id) }, status: "APPROVED" } }),
    resolveGear(lines.map((l) => ({ id: l.item.id, name: l.item.name, category: l.item.category, modelKey: l.item.modelKey }))),
  ]);
  const pickJob = b.status === "FUNDED" ? await db.job.findFirst({ where: { bookingId: b.id, type: "PICK" }, select: { id: true } }) : null;
  const done = scans.length, total = lines.length;
  const picked = new Set(scans.map((s) => s.bookingItemId));
  const out: WarehouseView = { packing: null, ready: null, substitutions: [], handover: null, returned: null };

  if (b.status === "FUNDED" && pickJob && done > 0 && !b.packedAt) out.packing = { done, total, items: lines.map((l) => ({ lineId: l.id, name: l.item.name, category: l.item.category, image: imgs[l.item.id]?.cover ?? null, picked: picked.has(l.id) })) };
  if (b.status === "FUNDED" && b.packedAt) {
    const offer = b.pickupSlot ? null : await slotOffer(user, b.id);
    out.ready = { slot: b.pickupSlot?.toISOString() ?? null, code: b.pickupCode, qr: b.pickupCode ? await qrSvg(b.pickupCode) : null, offer: offer ? { dayKey: offer.dayKey, slots: offer.slots } : null, location: b.house.pickupLocation, items: lines.map((l) => l.item.name) };
  }
  if (subs.length && b.status === "FUNDED" && !b.packedAt) {
    const items = await db.item.findMany({ where: { id: { in: subs.flatMap((s) => [s.fromItemId, s.toItemId]) } }, select: { id: true, name: true, category: true, modelKey: true } });
    const g = await resolveGear(items);
    const by = new Map(items.map((i) => [i.id, i]));
    out.substitutions = subs.map((s) => ({ id: s.id, fromName: by.get(s.fromItemId)?.name ?? "an item", toName: by.get(s.toItemId)?.name ?? "another item", fromImage: g[s.fromItemId]?.cover ?? null, toImage: g[s.toItemId]?.cover ?? null, fromCategory: by.get(s.fromItemId)?.category ?? "", toCategory: by.get(s.toItemId)?.category ?? "", priceDiffPaise: s.priceDiffPaise, depositDiffPaise: s.depositDiffPaise }));
  }
  const pk = hv.filter((h) => h.type === "PICKUP").length, rt = hv.filter((h) => h.type === "RETURN").length;
  if (b.status === "FUNDED" && pk > 0) out.handover = { done: pk, total };
  if (b.status === "PICKED_UP" && rt > 0) out.returned = { done: rt, total };
  return out.packing || out.ready || out.substitutions.length || out.handover || out.returned ? out : null;
}
