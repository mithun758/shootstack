import "server-only";
import { z } from "zod";
import { db } from "./client";
import { emit } from "@/lib/services/emit";
import type { SessionUser } from "@/lib/auth/session";
import type { Result } from "./bookings";

const input = z.object({ bookingId: z.string().uuid(), itemId: z.string().uuid(), text: z.string().trim().min(5, "Say a little more, so the house can understand it").max(500, "Keep it under 500 characters") });

/**
 * A renter tells the house about a problem with gear they have out. It becomes a defect on the item's passport, an audit
 * entry, an alert for the house and a timestamped confirmation for the renter. It never changes the booking's state.
 */
export async function reportIssue(user: SessionUser, raw: { bookingId: string; itemId: string; text: string }): Promise<Result<{ at: string }>> {
  if (user.role !== "CREATOR") return { ok: false, message: "You do not have access to do that." };
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check what you wrote." };
  const { bookingId, itemId, text } = parsed.data;
  return db.$transaction(async (tx) => {
    // Ownership is in the query: the booking has to be this renter's, and the gear has to be out with them right now.
    const b = await tx.booking.findFirst({ where: { id: bookingId, creatorId: user.id, status: "PICKED_UP" }, include: { house: { select: { name: true } }, items: { where: { itemId, lineStatus: "APPROVED" }, include: { item: { select: { name: true } } } } } });
    if (!b || b.items.length === 0) return { ok: false as const, message: "You can report a problem on gear that is out with you." };
    const at = new Date();
    const item = b.items[0].item;
    await tx.passportEntry.create({ data: { itemId, bookingId, kind: "DEFECT", payload: { bookingCode: b.code, description: text, reportedBy: "renter", reportedAt: at.toISOString(), renterName: user.creator?.name ?? "" } } });
    await tx.auditLog.create({ data: { actorId: user.id, action: "issue.reported", entity: "Booking", entityId: b.id, after: { itemId, text } } });
    await emit(tx, "issue.reported", { bookingId: b.id, code: b.code, briefId: b.briefId, renterId: user.id, renterName: user.creator?.name ?? "A renter", houseId: b.houseId, houseName: b.house.name, itemName: item.name, itemId, text, at: at.toISOString() });
    return { ok: true as const, at: at.toISOString() };
  });
}
