import "server-only";
import type { Prisma } from "@prisma/client";
import type { BookingEvent } from "@/lib/domain/booking";
import { planStatusNotifications } from "@/lib/domain/notification-plan";
import { notifyAll, type NotifyInput } from "./notifications";

/**
 * Called from the one place bookings change status, inside the same transaction. It works out who should hear
 * about the move, and writes the notifications alongside the status change itself.
 */
export async function notifyTransition(tx: Prisma.TransactionClient, bookingId: string, event: BookingEvent, o: { actorId?: string | null; reason?: string; partial?: boolean; quotePaise?: number } = {}): Promise<void> {
  const b = await tx.booking.findUnique({ where: { id: bookingId }, select: { id: true, code: true, briefId: true, creatorId: true, houseId: true, pickupAt: true, returnAt: true, creator: { select: { name: true } }, house: { select: { name: true, pickupLocation: true } }, _count: { select: { items: true } } } });
  if (!b) return;
  const plan = planStatusNotifications(event, { id: b.id, code: b.code, briefId: b.briefId, renter: b.creator.name, houseName: b.house.name, pickupLocation: b.house.pickupLocation, pickupAt: b.pickupAt, returnAt: b.returnAt, itemCount: b._count.items }, o);
  if (plan.length === 0) return;
  const admins = plan.some((p) => p.audience === "house") ? await tx.user.findMany({ where: { role: "HOUSE_ADMIN", houseId: b.houseId, status: "ACTIVE" }, select: { id: true } }) : [];
  const entries: NotifyInput[] = plan.flatMap((p) => {
    const ids = p.audience === "creator" ? [b.creatorId] : admins.map((a) => a.id);
    return ids.filter((id) => !(p.excludeActor && id === o.actorId)).map((userId) => ({ userId, type: p.type, payload: p.payload as Prisma.InputJsonObject }));
  });
  await notifyAll(tx, entries);
}
