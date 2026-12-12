import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { addPhotoPath, getItem } from "@/lib/db/catalogue";
import { MAX_PHOTOS_PER_ITEM, PHOTO_MAX_BYTES } from "@/lib/validation/item";
import { BUCKETS, storage } from "@/lib/services/storage";

export const runtime = "nodejs";

/** Identify the real image type from its first bytes. The client's content-type is not trusted. */
function sniff(b: Uint8Array): { ext: string; type: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", type: "image/png" };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: "webp", type: "image/webp" };
  return null;
}

const fail = (message: string, status: number) => NextResponse.json({ ok: false, message }, { status });

export async function POST(req: Request) {
  const user = await getSession();
  if (!user || (user.role !== "HOUSE_ADMIN" && user.role !== "INVENTORY") || !user.houseId) return fail("You do not have access to this", 403);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const itemId = z.string().uuid().safeParse(form?.get("itemId"));
  if (!itemId.success || !(file instanceof File)) return fail("Choose a photo to upload", 400);
  if (file.size === 0) return fail("That file is empty", 400);
  if (file.size > PHOTO_MAX_BYTES) return fail("That photo is too large. Try one under 5 MB", 413);

  const item = await getItem(user.houseId, itemId.data); // ownership
  if (!item) return fail("We could not find that item", 404);
  if (item.photos.length >= MAX_PHOTOS_PER_ITEM) return fail(`You can add up to ${MAX_PHOTOS_PER_ITEM} photos per item`, 409);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return fail("Use a JPEG, PNG or WebP photo", 415);

  const path = `houses/${user.houseId}/items/${item.id}/${randomUUID()}.${kind.ext}`;
  await storage.upload(BUCKETS.itemPhotos, path, bytes, kind.type);
  try {
    await addPhotoPath(user.houseId, item.id, path);
  } catch (e) {
    await storage.remove(BUCKETS.itemPhotos, [path]).catch(() => {});
    throw e;
  }
  return NextResponse.json({ ok: true, path });
}
