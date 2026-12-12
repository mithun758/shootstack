import "server-only";
import { listItems } from "./catalogue";
import { db } from "./client";
import { toResolved, attributionFor, type ImageRow } from "@/lib/gear-image";
import type { ItemDTO } from "@/components/catalogue/types";
import type { ManagedImage } from "@/components/catalogue/image-manager";

/** The catalogue as the drawer wants it, with each item's pictures (its model's gallery and its own). Shared by the admin and inventory screens. */
export async function catalogueDtos(houseId: string): Promise<ItemDTO[]> {
  const items = await listItems(houseId);
  const keys = [...new Set(items.map((i) => i.modelKey).filter((k): k is string => !!k))];
  const rows = (await db.gearImage.findMany({ where: { status: { not: "REJECTED" }, OR: [{ modelKey: { in: keys }, itemId: null }, { itemId: { in: items.map((i) => i.id) } }] }, orderBy: { sortOrder: "asc" } })) as ImageRow[];
  const view = (r: ImageRow, name: string): ManagedImage => ({ id: r.id, src: toResolved(r, name).src.w640, width: r.width, height: r.height, status: r.status, isCover: r.isCover, scope: r.itemId ? "unit" : "model", source: r.source, credit: attributionFor(r)?.text ?? null });
  return items.map((i) => ({
    id: i.id, name: i.name, category: i.category, serial: i.serial, valuePaise: i.valueInrPaise, dayRatePaise: i.dayRateInrPaise,
    depositType: i.depositRuleType, depositAmount: i.depositRuleAmount, components: i.components, photos: i.photos, status: i.status, modelKey: i.modelKey,
    images: rows.filter((r) => r.itemId === i.id || (!r.itemId && r.modelKey === i.modelKey)).map((r) => view(r, i.name)),
  }));
}
