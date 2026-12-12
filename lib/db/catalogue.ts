import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./client";
import type { ItemInput } from "@/lib/validation/item";
import { imageKeyFor } from "@/lib/gear-models";
import { modelKeyFor } from "@/lib/gear-catalogue";

export class CatalogueError extends Error {
  constructor(message: string, public field?: string) { super(message); this.name = "CatalogueError"; }
}

const newQrCode = () => `SS-${randomBytes(5).toString("hex").toUpperCase()}`;

/** Every function takes the houseId from the signed-in user's row. Never from the client. */
export function listItems(houseId: string) {
  return db.item.findMany({ where: { houseId }, orderBy: [{ category: "asc" }, { name: "asc" }] });
}

export function getItem(houseId: string, itemId: string) {
  return db.item.findFirst({ where: { id: itemId, houseId } });
}

function data(input: ItemInput) {
  return {
    name: input.name, category: input.category, serial: input.serial,
    valueInrPaise: input.value, dayRateInrPaise: input.dayRate,
    depositRuleType: input.depositType, depositRuleAmount: input.depositAmount,
    components: input.components, status: input.status,
    imageKey: imageKeyFor(input.name), // the visual family it belongs to; an uploaded catalogue photo, if any, still comes first
  };
}

function mapKnown(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new CatalogueError("You already have an item with that serial number", "serial");
  throw e;
}

export async function createItem(houseId: string, input: ItemInput) {
  try {
    const slug = input.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return await db.item.create({ data: { ...data(input), modelKey: modelKeyFor(input.name) ?? (slug || null), houseId, photos: [], qrCode: newQrCode() } });
  } catch (e) { return mapKnown(e); }
}

export async function updateItem(houseId: string, itemId: string, input: ItemInput) {
  // Retiring is the only change that needs a look at the item's bookings first.
  if (input.status === "RETIRED") {
    const upcoming = await db.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM "ItemReservation" r JOIN "Item" i ON i.id = r."itemId"
      WHERE r."itemId" = ${itemId}::uuid AND i."houseId" = ${houseId}::uuid AND i.status <> 'RETIRED' AND upper(r.period) > now()`;
    if (Number(upcoming[0].n) > 0) throw new CatalogueError("This item has upcoming bookings. Mark it under repair or wait until they finish", "status");
  }
  try {
    const before = await db.item.findFirst({ where: { id: itemId, houseId }, select: { status: true, name: true, house: { select: { name: true } } } });
    // One query. houseId in the filter keeps ownership in the query itself.
    const r = await db.item.updateMany({ where: { id: itemId, houseId }, data: data(input) });
    if (r.count !== 1) throw new CatalogueError("We could not find that item");
    if (before && before.status !== input.status) await itemStatusChanged({ houseId, houseName: before.house.name, itemId, itemName: before.name, status: input.status });
  } catch (e) { return mapKnown(e); }
}

export async function addPhotoPath(houseId: string, itemId: string, path: string) {
  const r = await db.item.updateMany({ where: { id: itemId, houseId }, data: { photos: { push: path } } });
  if (r.count !== 1) throw new CatalogueError("We could not find that item");
}

export async function removePhotoPath(houseId: string, itemId: string, path: string): Promise<boolean> {
  const item = await getItem(houseId, itemId);
  if (!item || !item.photos.includes(path)) return false;
  await db.item.updateMany({ where: { id: itemId, houseId }, data: { photos: item.photos.filter((p) => p !== path) } });
  return true;
}

/** The house looks again (calendar repair blocks), and so does every renter whose unsent kit holds the item. */
async function itemStatusChanged(o: { houseId: string; houseName: string; itemId: string; itemName: string; status: string }) {
  const { emit } = await import("@/lib/services/emit");
  const { announce } = await import("@/lib/services/live");
  const { scope } = await import("@/lib/events");
  await db.$transaction(async (tx) => {
    await announce(tx, [scope.house(o.houseId)]);
    if (o.status === "AVAILABLE") return;
    const drafts = await tx.booking.findMany({ where: { status: "DRAFT", items: { some: { itemId: o.itemId } } }, select: { id: true, code: true, briefId: true, creatorId: true } });
    for (const d of drafts) await emit(tx, "item.under_repair", { bookingId: d.id, code: d.code, briefId: d.briefId, renterId: d.creatorId, houseId: o.houseId, houseName: o.houseName, itemName: o.itemName, itemId: o.itemId });
  });
}
