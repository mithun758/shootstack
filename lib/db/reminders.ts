import "server-only";
import { db } from "./client";
import { pickupReminderDue } from "@/lib/domain/reminders";
import { notifyAll, flushOutbox, type NotifyInput } from "@/lib/services/notifications";

export interface ReminderRun { checked: number; reminded: number; flushed: { sent: number; skipped: number; failed: number } }

/**
 * The day-before reminder for confirmed bookings, sent once per booking, to the creator and to the house.
 * Safe to run as often as you like. Also sends anything still waiting in the WhatsApp outbox.
 */
export async function runPickupReminders(now: Date = new Date(), opts: { bookingIds?: string[]; houseIds?: string[] } = {}): Promise<ReminderRun> {
  const out: ReminderRun = { checked: 0, reminded: 0, flushed: { sent: 0, skipped: 0, failed: 0 } };
  const horizon = new Date(now.getTime() + 2 * 86_400_000);
  const bookings = await db.booking.findMany({
    where: { status: { in: ["APPROVED", "FUNDED"] }, pickupAt: { gt: now, lt: horizon }, ...(opts.bookingIds ? { id: { in: opts.bookingIds } } : {}), ...(opts.houseIds ? { houseId: { in: opts.houseIds } } : {}) },
    select: { id: true, code: true, briefId: true, creatorId: true, houseId: true, pickupAt: true, creator: { select: { name: true } }, house: { select: { name: true, pickupLocation: true } } },
  });
  for (const b of bookings) {
    out.checked++;
    const sent = await db.notification.findFirst({ where: { type: "PICKUP_REMINDER", channel: "IN_APP", payload: { path: ["bookingId"], equals: b.id } }, select: { id: true } });
    const due = pickupReminderDue(now, b.pickupAt!, !!sent);
    if (!due.due) continue;
    const admins = await db.user.findMany({ where: { role: "HOUSE_ADMIN", houseId: b.houseId, status: "ACTIVE" }, select: { id: true } });
    const base = { bookingId: b.id, code: b.code, houseName: b.house.name, pickupLocation: b.house.pickupLocation, pickupAt: b.pickupAt!.toISOString(), when: due.when, renter: b.creator.name };
    const entries: NotifyInput[] = [
      { userId: b.creatorId, type: "PICKUP_REMINDER", payload: { ...base, href: b.briefId ? `/shoots/${b.briefId}` : "/shoots" } },
      ...admins.map((a) => ({ userId: a.id, type: "PICKUP_REMINDER" as const, payload: { ...base, href: "/today" } })),
    ];
    await notifyAll(db, entries);
    out.reminded++;
  }
  out.flushed = await flushOutbox();
  return out;
}
