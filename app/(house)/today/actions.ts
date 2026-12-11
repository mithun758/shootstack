"use server";
import { z } from "zod";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { peekBooking, searchHouse } from "@/lib/db/today";

export async function peekBookingAction(bookingId: string) {
  const user = await requireRole("HOUSE_ADMIN");
  const id = z.string().uuid().safeParse(bookingId);
  return id.success ? peekBooking(requireHouseId(user), id.data) : null;
}

export async function searchHouseAction(query: string) {
  const user = await requireRole("HOUSE_ADMIN");
  const q = z.string().max(60).safeParse(query);
  return q.success ? searchHouse(requireHouseId(user), q.data) : { bookings: [], items: [] };
}
