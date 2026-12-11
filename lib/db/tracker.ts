import "server-only";
import { db } from "./client";
import { stepIndexOf } from "@/lib/domain/tracker";

/** When each step happened, from the audit trail. Scoped to the creator's own booking. */
export async function trackerEvents(creatorId: string, bookingId: string): Promise<{ step: number; at: string }[]> {
  const owned = await db.booking.findFirst({ where: { id: bookingId, creatorId }, select: { id: true } });
  if (!owned) return [];
  const rows = await db.auditLog.findMany({ where: { entity: "Booking", entityId: bookingId, action: { startsWith: "booking." } }, orderBy: { at: "asc" }, select: { action: true, at: true } });
  const seen = new Map<number, string>();
  for (const r of rows) { const i = stepIndexOf(r.action); if (i >= 0 && !seen.has(i)) seen.set(i, r.at.toISOString()); }
  return [...seen].map(([step, at]) => ({ step, at }));
}

/** The booking a creator currently has out on a shoot, if any. */
export function activeRental(creatorId: string) {
  return db.booking.findFirst({
    where: { creatorId, status: "PICKED_UP", returnAt: { not: null } }, orderBy: { returnAt: "asc" },
    select: {
      id: true, briefId: true, returnAt: true, lateFeePaise: true, brief: { select: { shootType: true } }, deposit: { select: { heldPaise: true, deductedPaise: true } },
      house: { select: { lateFeePerDayPct: true } },
      items: { where: { lineStatus: "APPROVED" }, select: { itemId: true, dayRatePaise: true, item: { select: { name: true, category: true, imageKey: true, catalogImagePath: true } } } },
    },
  });
}
