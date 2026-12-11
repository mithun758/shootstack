"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { approveBooking, rejectBooking } from "@/lib/db/bookings";

const uuid = z.string().uuid();

export async function approveAction(bookingId: string, decision: { kind: "all" } | { kind: "partial"; approvedLineIds: string[]; quotePaise: number }) {
  const user = await requireRole("HOUSE_ADMIN");
  const input = z.object({
    bookingId: uuid,
    decision: z.discriminatedUnion("kind", [z.object({ kind: z.literal("all") }), z.object({ kind: z.literal("partial"), approvedLineIds: z.array(uuid).min(1).max(40), quotePaise: z.number().int().positive().max(2_000_000_000) })]),
  }).safeParse({ bookingId, decision });
  if (!input.success) return { ok: false as const, message: "Check the items and the quote, then try again." };
  const r = await approveBooking(user, input.data.bookingId, input.data.decision);
  revalidatePath("/inbox"); revalidatePath("/calendar");
  return r;
}

export async function rejectAction(bookingId: string, reason: string) {
  const user = await requireRole("HOUSE_ADMIN");
  const input = z.object({ bookingId: uuid, reason: z.string().trim().min(3, "Add a reason so the creator knows what happened.").max(500, "Keep the reason under 500 characters.") }).safeParse({ bookingId, reason });
  if (!input.success) return { ok: false as const, message: input.error.issues[0]?.message ?? "Add a reason." };
  const r = await rejectBooking(user, input.data.bookingId, input.data.reason);
  revalidatePath("/inbox");
  return r;
}
