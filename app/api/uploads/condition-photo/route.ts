import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { handoverPrefix } from "@/lib/db/handovers";
import { requiredShots, type ShotKey } from "@/lib/domain/handover";
import { DOC_MAX_BYTES, sniffDocument } from "@/lib/validation/creator";
import { BUCKETS, storage } from "@/lib/services/storage";

export const runtime = "nodejs";

const fail = (message: string, status: number) => NextResponse.json({ ok: false, message }, { status });
const form = z.object({
  bookingId: z.string().uuid(),
  purpose: z.enum(["PICKUP", "RETURN", "EVIDENCE", "RESPONSE"]),
  itemId: z.string().uuid().optional(),
  shot: z.enum(["front", "back", "mount", "screen", "side"]).optional(),
});

/**
 * Condition photos for four purposes, each with its own rules about who may upload and when:
 * warehouse staff at pickup and return, the house adding damage evidence, the creator answering a concern.
 */
export async function POST(req: Request) {
  const user = await getSession();
  if (!user) return fail("Sign in to upload photos.", 401);

  const data = await req.formData().catch(() => null);
  const file = data?.get("file");
  const parsed = form.safeParse({ bookingId: data?.get("bookingId"), purpose: data?.get("purpose"), itemId: data?.get("itemId") ?? undefined, shot: data?.get("shot") ?? undefined });
  if (!parsed.success || !(file instanceof File)) return fail("Choose a photo to upload.", 400);
  if (file.size === 0) return fail("That photo is empty.", 400);
  if (file.size > DOC_MAX_BYTES) return fail("That photo is too large. Try one under 5 MB.", 413);
  const { bookingId, purpose, itemId, shot } = parsed.data;

  const booking = await db.booking.findUnique({ where: { id: bookingId }, include: { items: { include: { item: true } }, concern: true } });
  if (!booking) return fail("We could not find that booking.", 404);

  let dir: string, name: string;
  if (purpose === "PICKUP" || purpose === "RETURN") {
    if (user.role !== "WAREHOUSE" || user.houseId !== booking.houseId) return fail("You do not have access to do that.", 403);
    if (booking.status !== (purpose === "PICKUP" ? "FUNDED" : "PICKED_UP")) return fail("This booking is not ready for that step.", 409);
    const line = booking.items.find((l) => l.itemId === itemId && l.lineStatus === "APPROVED");
    if (!line || !shot) return fail("That item is not part of this booking.", 404);
    if (!requiredShots(line.item.category).includes(shot as ShotKey)) return fail("That is not one of the photos this item needs.", 400);
    dir = handoverPrefix(booking.houseId, booking.id, line.itemId, purpose); name = shot;
  } else if (purpose === "EVIDENCE") {
    if (user.role !== "HOUSE_ADMIN" || user.houseId !== booking.houseId) return fail("You do not have access to do that.", 403);
    if (!["RETURNED_PENDING_INSPECTION", "INSPECTED"].includes(booking.status) || booking.concern?.status === "SETTLED") return fail("This booking is not open for a concern.", 409);
    dir = `houses/${booking.houseId}/bookings/${booking.id}/concern/`; name = "evidence";
  } else {
    if (user.role !== "CREATOR" || user.id !== booking.creatorId) return fail("You do not have access to do that.", 403);
    if (booking.concern?.status !== "OPEN") return fail("There is no concern waiting for your response.", 409);
    dir = `houses/${booking.houseId}/bookings/${booking.id}/response/`; name = "photo";
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffDocument(bytes);
  if (!kind || !kind.type.startsWith("image/")) return fail("Use a JPEG, PNG or WebP photo.", 415);
  const path = `${dir}${name}-${randomUUID()}.${kind.ext}`;
  await storage.upload(BUCKETS.conditionPhotos, path, bytes, kind.type);
  return NextResponse.json({ ok: true, path });
}
