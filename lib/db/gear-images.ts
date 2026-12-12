import "server-only";
import { db } from "./client";
import { getGearImages, type ImageRow, type GearItemRef, type ResolvedGear } from "@/lib/gear-image";

/** The approved pictures for a set of items, in one query. Pending and rejected pictures are not even read. */
export async function resolveGear(items: GearItemRef[]): Promise<Record<string, ResolvedGear>> {
  const keys = [...new Set(items.map((i) => i.modelKey).filter((k): k is string => !!k))];
  const ids = items.map((i) => i.id);
  const rows = (keys.length || ids.length)
    ? ((await db.gearImage.findMany({ where: { status: "APPROVED", OR: [{ modelKey: { in: keys }, itemId: null }, { itemId: { in: ids } }] }, orderBy: [{ sortOrder: "asc" }] })) as ImageRow[])
    : [];
  return Object.fromEntries(items.map((i) => [i.id, getGearImages(i, rows)]));
}

// ───────────────────────── Managing pictures (inventory and admin) ─────────────────────────
import { randomUUID } from "node:crypto";
import { processImage } from "@/lib/images/process";
import { gearStorage } from "@/lib/services/gear-storage";
import { imageFiles } from "@/lib/gear-image";

export class GearImageError extends Error { constructor(message: string) { super(message); this.name = "GearImageError"; } }
export type ThirdParty = { source: "WIKIMEDIA" | "UNSPLASH" | "PEXELS"; author: string; licence: string; sourceUrl: string };
export interface AddInput {
  modelKey: string; itemId?: string | null; bytes: Uint8Array; by: { id: string; role: "HOUSE_ADMIN" | "INVENTORY" };
  /** Omitted for the person's own photo. */ thirdParty?: ThirdParty & { checkedLicence?: boolean };
  crop?: { x: number; y: number; w: number; h: number } | null;
}

/** Our own photos go live at once. Anyone else's waits in the review queue, unless a house admin says they checked the licence. */
export function initialStatus(i: Pick<AddInput, "thirdParty" | "by">): "APPROVED" | "PENDING_REVIEW" {
  if (!i.thirdParty) return "APPROVED";
  return i.by.role === "HOUSE_ADMIN" && i.thirdParty.checkedLicence ? "APPROVED" : "PENDING_REVIEW";
}

export async function addGearImage(i: AddInput) {
  if (i.thirdParty) {
    const t = i.thirdParty;
    if (!t.author.trim() || !t.sourceUrl.trim() || !t.licence.trim()) throw new GearImageError("Say whose photo it is, under which licence, and where it came from");
    if (!/^https?:\/\//i.test(t.sourceUrl)) throw new GearImageError("The source link must start with http:// or https://");
  }
  const count = await db.gearImage.count({ where: { modelKey: i.modelKey, itemId: i.itemId ?? null, status: { not: "REJECTED" } } });
  if (count >= 8) throw new GearImageError("A gallery holds up to 8 pictures");
  const p = await processImage(i.bytes, { crop: i.thirdParty ? null : i.crop }); // third-party pictures are never cropped or altered
  const id = randomUUID();
  const base = `${i.modelKey}/${id}`;
  const f = imageFiles(base);
  await Promise.all([gearStorage.put(f.w1600, p.w1600, "image/webp"), gearStorage.put(f.w640, p.w640, "image/webp"), gearStorage.put(`${base}-orig.${p.originalExt}`, p.original, p.originalExt === "jpg" ? "image/jpeg" : `image/${p.originalExt}`)]);
  const status = initialStatus(i);
  const hasCover = await db.gearImage.count({ where: { modelKey: i.modelKey, itemId: null, isCover: true } });
  const row = await db.gearImage.create({
    data: {
      id, modelKey: i.modelKey, itemId: i.itemId ?? null, storagePath: base, width: p.width, height: p.height,
      source: i.thirdParty?.source ?? "UPLOAD", author: i.thirdParty?.author.trim() ?? null, licence: i.thirdParty?.licence.trim() ?? null, sourceUrl: i.thirdParty?.sourceUrl.trim() ?? null,
      status, isCover: !i.itemId && status === "APPROVED" && hasCover === 0, sortOrder: count, createdBy: i.by.id,
      approvedBy: status === "APPROVED" ? i.by.id : null, approvedAt: status === "APPROVED" ? new Date() : null,
    },
  });
  await touch(i.modelKey);
  return row;
}

/** Pictures changed: refresh the pages that show them. Best effort, since scripts run outside a request. */
async function touch(modelKey: string) {
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath("/gear", "layout"); revalidatePath("/credits"); revalidatePath(`/gear/item/${modelKey}`);
  } catch { /* not in a request */ }
}

export async function decideGearImage(id: string, by: string, decision: "APPROVE" | "REJECT" | "COVER") {
  const row = await db.gearImage.findUnique({ where: { id } });
  if (!row) throw new GearImageError("We could not find that picture");
  if (decision === "REJECT") { await db.gearImage.update({ where: { id }, data: { status: "REJECTED", isCover: false } }); }
  else {
    await db.$transaction(async (tx) => {
      if (decision === "COVER" && !row.itemId) await tx.gearImage.updateMany({ where: { modelKey: row.modelKey, itemId: null, isCover: true }, data: { isCover: false } });
      await tx.gearImage.update({ where: { id }, data: { status: "APPROVED", approvedBy: row.approvedBy ?? by, approvedAt: row.approvedAt ?? new Date(), ...(decision === "COVER" && !row.itemId ? { isCover: true } : {}) } });
    });
  }
  await touch(row.modelKey);
}

export async function removeGearImage(id: string) {
  const row = await db.gearImage.findUnique({ where: { id } });
  if (!row) return;
  await db.gearImage.delete({ where: { id } });
  const f = imageFiles(row.storagePath);
  await gearStorage.remove([f.w1600, f.w640]).catch(() => {});
  if (row.isCover && !row.itemId) { const next = await db.gearImage.findFirst({ where: { modelKey: row.modelKey, itemId: null, status: "APPROVED" }, orderBy: { sortOrder: "asc" } }); if (next) await db.gearImage.update({ where: { id: next.id }, data: { isCover: true } }); }
  await touch(row.modelKey);
}

export async function reorderGearImages(modelKey: string, itemId: string | null, orderedIds: string[]) {
  await db.$transaction(orderedIds.map((id, n) => db.gearImage.updateMany({ where: { id, modelKey, itemId }, data: { sortOrder: n } })));
  await touch(modelKey);
}

export const listManaged = (modelKey: string, itemId: string | null) => db.gearImage.findMany({ where: { modelKey, itemId, status: { not: "REJECTED" } }, orderBy: [{ sortOrder: "asc" }] });

/** The review queue: pending pictures grouped by model, oldest first. */
export async function listPending() {
  const rows = await db.gearImage.findMany({ where: { status: "PENDING_REVIEW" }, orderBy: [{ modelKey: "asc" }, { createdAt: "asc" }] });
  const g = new Map<string, typeof rows>();
  for (const r of rows) g.set(r.modelKey, [...(g.get(r.modelKey) ?? []), r]);
  return [...g].map(([modelKey, images]) => ({ modelKey, images }));
}

/** Every third-party picture customers can see, for /credits. */
export const listCredits = () => db.gearImage.findMany({ where: { status: "APPROVED", source: { in: ["WIKIMEDIA", "UNSPLASH", "PEXELS", "PRESS"] } }, orderBy: [{ modelKey: "asc" }, { sortOrder: "asc" }] });

/** The model key an item's pictures hang from. Items outside the demo catalogue get one made from their name, once. */
export async function ensureModelKey(houseId: string, itemId: string): Promise<{ id: string; modelKey: string; name: string; category: string } | null> {
  const item = await db.item.findFirst({ where: { id: itemId, houseId }, select: { id: true, name: true, category: true, modelKey: true } });
  if (!item) return null;
  if (item.modelKey) return { ...item, modelKey: item.modelKey };
  const { modelKeyFor } = await import("@/lib/gear-catalogue");
  const slug = item.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const key = modelKeyFor(item.name) ?? (slug || `item-${item.id.slice(0, 8)}`);
  await db.item.updateMany({ where: { id: item.id, houseId, modelKey: null }, data: { modelKey: key } });
  return { ...item, modelKey: key };
}

/** Does this picture belong to something this house stocks? Ownership for every change. */
export async function ownsImage(houseId: string, imageId: string) {
  const row = await db.gearImage.findUnique({ where: { id: imageId } });
  if (!row) return null;
  const mine = await db.item.count({ where: { houseId, ...(row.itemId ? { id: row.itemId } : { modelKey: row.modelKey }) } });
  return mine > 0 ? row : null;
}
