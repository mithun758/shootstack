import "server-only";
import { db } from "./client";
import { bookingLateFeePaise, dueReminderStage, isOverdue, nextBookingAtRisk, REMINDER_LABEL } from "@/lib/domain/lateFees";
import { notify, notifyMany } from "@/lib/services/notifications";

export interface OverdueRun { checked: number; flagged: number; feesUpdated: number; reminders: number; atRisk: number }

/**
 * Runs every 15 minutes. Flags bookings that are past due with something still out, keeps the running late
 * fee current, sends each reminder once, and warns the house when the next booking is close. Safe to run
 * twice in a row: the second run finds nothing new to do.
 */
export async function runOverdueCheck(now: Date = new Date(), opts: { houseIds?: string[]; bookingIds?: string[] } = {}): Promise<OverdueRun> {
  const out: OverdueRun = { checked: 0, flagged: 0, feesUpdated: 0, reminders: 0, atRisk: 0 };
  const bookings = await db.booking.findMany({
    // The scheduled job looks at every house. Tests pass houseIds or bookingIds so a simulated clock can never reach real data.
    where: { status: "PICKED_UP", returnAt: { not: null, lt: now }, ...(opts.houseIds ? { houseId: { in: opts.houseIds } } : {}), ...(opts.bookingIds ? { id: { in: opts.bookingIds } } : {}) },
    include: {
      creator: { select: { name: true } },
      house: { select: { name: true, lateFeePerDayPct: true, lateGraceMinutes: true } },
      items: { where: { lineStatus: "APPROVED" }, include: { item: { select: { name: true } }, handovers: { where: { type: "RETURN" }, select: { scannedAt: true } } } },
    },
  });

  for (const b of bookings) {
    out.checked++;
    const returnAt = b.returnAt!;
    const outstanding = b.items.filter((l) => l.handovers.length === 0);
    if (!isOverdue(now, returnAt, outstanding.length === 0)) continue;

    const fee = bookingLateFeePaise(b.items.map((l) => ({ dayRatePaise: l.dayRatePaise, returnedAt: l.handovers[0]?.scannedAt ?? null })), { returnAt, now, pct: b.house.lateFeePerDayPct, graceMinutes: b.house.lateGraceMinutes });
    const admins = await db.user.findMany({ where: { role: "HOUSE_ADMIN", houseId: b.houseId }, select: { id: true } });

    if (!b.overdue || b.lateFeePaise !== fee) {
      await db.booking.update({ where: { id: b.id }, data: { overdue: true, lateFeePaise: fee } });
      if (!b.overdue) {
        out.flagged++;
        await db.auditLog.create({ data: { actorId: null, action: "booking.overdue", entity: "Booking", entityId: b.id, after: { outstanding: outstanding.length } } });
        await notifyMany(db, admins.map((a) => a.id), "OVERDUE_ALERT", { bookingId: b.id, code: b.code, renter: b.creator.name, outstanding: outstanding.map((l) => l.item.name) });
      }
      if (b.lateFeePaise !== fee) out.feesUpdated++;
    }

    const stage = dueReminderStage(now, returnAt, b.lastReminderAt);
    if (stage !== null) {
      // Claim the stage first, so two overlapping runs cannot both send it.
      const claimed = await db.booking.updateMany({ where: { id: b.id, OR: [{ lastReminderAt: null }, { lastReminderAt: b.lastReminderAt }] }, data: { lastReminderAt: now } });
      if (claimed.count === 1) {
        out.reminders++;
        await notify(db, { userId: b.creatorId, type: "OVERDUE_REMINDER", payload: { bookingId: b.id, code: b.code, houseName: b.house.name, href: b.briefId ? `/shoots/${b.briefId}` : "/shoots", stage, when: REMINDER_LABEL[stage], items: outstanding.map((l) => l.item.name), lateFeePaise: fee } });
      }
    }

    // Is the next booking for any of these items about to be let down?
    for (const l of outstanding) {
      const next = await db.$queryRaw<{ bookingId: string; start: Date; code: string | null }[]>`
        SELECT r."bookingId", lower(r.period) AS start, b.code
        FROM "ItemReservation" r JOIN "Booking" b ON b.id = r."bookingId"
        WHERE r."itemId" = ${l.itemId}::uuid AND r."bookingId" <> ${b.id}::uuid AND b.status IN ('APPROVED', 'FUNDED') AND lower(r.period) >= ${returnAt}::timestamptz
        ORDER BY lower(r.period) ASC LIMIT 1`;
      const n = next[0];
      if (!n || !nextBookingAtRisk(n.start, now)) continue;
      for (const a of admins) {
        const already = await db.notification.findFirst({ where: { userId: a.id, type: "NEXT_BOOKING_AT_RISK", AND: [{ payload: { path: ["bookingId"], equals: b.id } }, { payload: { path: ["itemId"], equals: l.itemId } }, { payload: { path: ["nextBookingId"], equals: n.bookingId } }] }, select: { id: true } });
        if (already) continue;
        out.atRisk++;
        await notify(db, { userId: a.id, type: "NEXT_BOOKING_AT_RISK", payload: { bookingId: b.id, code: b.code, itemId: l.itemId, itemName: l.item.name, nextBookingId: n.bookingId, nextCode: n.code, nextStart: n.start.toISOString() } });
      }
    }
  }
  return out;
}
