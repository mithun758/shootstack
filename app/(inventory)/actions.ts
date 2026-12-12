"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { GearImageError, decideGearImage, ownsImage, removeGearImage, reorderGearImages } from "@/lib/db/gear-images";
import { requireHouseId } from "@/lib/auth/guards";

export type DecideResult = { ok: true } | { ok: false; message: string };

export async function decideImageAction(id: string, decision: "APPROVE" | "REJECT" | "COVER"): Promise<DecideResult> {
  const user = await requireRole("INVENTORY", "HOUSE_ADMIN");
  const input = z.object({ id: z.string().uuid(), decision: z.enum(["APPROVE", "REJECT", "COVER"]) }).safeParse({ id, decision });
  if (!input.success) return { ok: false, message: "Something is off with that request." };
  try { await decideGearImage(input.data.id, user.id, input.data.decision); return { ok: true }; }
  catch (e) { if (e instanceof GearImageError) return { ok: false, message: e.message }; console.error("decideImageAction", e); return { ok: false, message: "We could not save that. Try again." }; }
}

const uuid = z.string().uuid();

/** Change a picture of something this house stocks: make it the cover, or delete it. */
export async function manageImageAction(id: string, op: "COVER" | "DELETE"): Promise<DecideResult> {
  const user = await requireRole("INVENTORY", "HOUSE_ADMIN");
  const input = z.object({ id: uuid, op: z.enum(["COVER", "DELETE"]) }).safeParse({ id, op });
  if (!input.success) return { ok: false, message: "Something is off with that request." };
  const row = await ownsImage(requireHouseId(user), input.data.id); // ownership in the query
  if (!row) return { ok: false, message: "We could not find that picture" };
  if (input.data.op === "DELETE") { await removeGearImage(row.id); return { ok: true }; }
  if (row.status !== "APPROVED") return { ok: false, message: "Approve the picture before making it the cover" };
  await decideGearImage(row.id, user.id, "COVER");
  return { ok: true };
}

export async function reorderImagesAction(modelKey: string, itemId: string | null, ids: string[]): Promise<DecideResult> {
  const user = await requireRole("INVENTORY", "HOUSE_ADMIN");
  const input = z.object({ modelKey: z.string().min(1).max(80), itemId: uuid.nullable(), ids: z.array(uuid).max(8) }).safeParse({ modelKey, itemId, ids });
  if (!input.success) return { ok: false, message: "Something is off with that request." };
  for (const id of input.data.ids) if (!(await ownsImage(requireHouseId(user), id))) return { ok: false, message: "We could not find that picture" };
  await reorderGearImages(input.data.modelKey, input.data.itemId, input.data.ids);
  return { ok: true };
}
