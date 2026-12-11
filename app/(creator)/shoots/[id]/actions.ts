"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { requestBooking, updateKit } from "@/lib/db/bookings";
import { FUNDING_MODES } from "@/lib/validation/creator";

const uuid = z.string().uuid();

export async function updateKitAction(bookingId: string, itemIds: string[]) {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: uuid, itemIds: z.array(uuid).max(40) }).safeParse({ bookingId, itemIds });
  if (!input.success) return { ok: false as const, message: "Something is off with that kit. Refresh and try again." };
  const r = await updateKit(user, input.data.bookingId, input.data.itemIds);
  revalidatePath("/shoots/[id]", "page");
  return r;
}

export async function requestBookingAction(args: { bookingId: string; pickupKey: string; returnKey: string; fundingMode: string }) {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: uuid, pickupKey: z.string(), returnKey: z.string(), fundingMode: z.enum(FUNDING_MODES, { message: "Choose how this shoot is funded" }) }).safeParse(args);
  if (!input.success) return { ok: false as const, message: input.error.issues[0]?.message ?? "Check your dates and funding choice." };
  const r = await requestBooking(user, input.data);
  revalidatePath("/shoots/[id]", "page");
  revalidatePath("/shoots");
  return r;
}
