import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { GearImageError, addGearImage, ensureModelKey } from "@/lib/db/gear-images";
import { ImageError } from "@/lib/images/process";

export const runtime = "nodejs";
const fail = (message: string, status: number) => NextResponse.json({ ok: false, message }, { status });

const fields = z.object({
  itemId: z.string().uuid(), scope: z.enum(["model", "unit"]).default("model"),
  source: z.enum(["UPLOAD", "WIKIMEDIA", "UNSPLASH", "PEXELS"]).default("UPLOAD"),
  author: z.string().max(160).optional(), licence: z.string().max(80).optional(), sourceUrl: z.string().max(500).optional(), checkedLicence: z.enum(["1", "0"]).optional(),
  crop: z.string().max(200).optional(),
});

export async function POST(req: Request) {
  const user = await getSession();
  if (!user || (user.role !== "HOUSE_ADMIN" && user.role !== "INVENTORY") || !user.houseId) return fail("You do not have access to this", 403);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const f = fields.safeParse(Object.fromEntries([...(form?.entries() ?? [])].filter(([, v]) => typeof v === "string")));
  if (!f.success || !(file instanceof File)) return fail("Choose a photo to upload", 400);
  if (file.size === 0) return fail("That file is empty", 400);
  if (file.size > 15 * 1024 * 1024) return fail("That file is over 15 MB", 413);
  const item = await ensureModelKey(user.houseId, f.data.itemId); // ownership: the item must be in this person's house
  if (!item) return fail("We could not find that item", 404);
  let crop: { x: number; y: number; w: number; h: number } | null = null;
  if (f.data.crop) { const c = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0.05).max(1), h: z.number().min(0.05).max(1) }).safeParse(JSON.parse(f.data.crop)); if (c.success) crop = c.data; }
  try {
    const row = await addGearImage({
      modelKey: item.modelKey, itemId: f.data.scope === "unit" ? item.id : null, bytes: new Uint8Array(await file.arrayBuffer()), by: { id: user.id, role: user.role }, crop,
      thirdParty: f.data.source === "UPLOAD" ? undefined : { source: f.data.source, author: f.data.author ?? "", licence: f.data.licence ?? "", sourceUrl: f.data.sourceUrl ?? "", checkedLicence: f.data.checkedLicence === "1" },
    });
    return NextResponse.json({ ok: true, id: row.id, status: row.status });
  } catch (e) {
    if (e instanceof ImageError || e instanceof GearImageError) return fail(e.message, 422);
    console.error("gear-image upload failed", e);
    return fail("We could not save that picture. Try again.", 500);
  }
}
