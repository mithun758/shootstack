"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { CatalogueError, createItem, getItem, removePhotoPath, updateItem } from "@/lib/db/catalogue";
import { db } from "@/lib/db/client";
import { itemFormSchema } from "@/lib/validation/item";
import { qrSvg } from "@/lib/services/qr";
import { BUCKETS, storage } from "@/lib/services/storage";

export type SaveState =
  | { ok: true; itemId: string; created: boolean }
  | { ok: false; message?: string; errors?: Record<string, string> }
  | null;

export async function saveItemAction(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireRole("HOUSE_ADMIN", "INVENTORY");
  const houseId = requireHouseId(user);
  const itemId = formData.get("itemId");
  const parsed = itemFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, errors, message: "Check the highlighted fields" };
  }
  try {
    if (typeof itemId === "string" && itemId) {
      const id = z.string().uuid().parse(itemId);
      await updateItem(houseId, id, parsed.data);
      revalidatePath("/catalogue");
      return { ok: true, itemId: id, created: false };
    }
    const item = await createItem(houseId, parsed.data);
    revalidatePath("/catalogue");
    return { ok: true, itemId: item.id, created: true };
  } catch (e) {
    if (e instanceof CatalogueError) return { ok: false, errors: e.field ? { [e.field]: e.message } : undefined, message: e.message };
    console.error("saveItemAction failed", e);
    return { ok: false, message: "Something went wrong saving this item. Please try again" };
  }
}

export async function removePhotoAction(itemId: string, path: string): Promise<{ ok: boolean }> {
  const user = await requireRole("HOUSE_ADMIN", "INVENTORY");
  const houseId = requireHouseId(user);
  const id = z.string().uuid().parse(itemId);
  if (!path.startsWith(`houses/${houseId}/items/${id}/`)) return { ok: false };
  const removed = await removePhotoPath(houseId, id, path);
  if (removed) await storage.remove(BUCKETS.itemPhotos, [path]);
  revalidatePath("/catalogue");
  return { ok: removed };
}

export async function qrLabelAction(itemId: string) {
  const user = await requireRole("HOUSE_ADMIN", "INVENTORY");
  const houseId = requireHouseId(user);
  const item = await getItem(houseId, z.string().uuid().parse(itemId));
  if (!item) return null;
  const house = await db.rentalHouse.findUnique({ where: { id: houseId }, select: { name: true } });
  return { svg: await qrSvg(item.qrCode), name: item.name, serial: item.serial, code: item.qrCode, houseName: house?.name ?? "" };
}
