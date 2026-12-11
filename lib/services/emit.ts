import "server-only";
import type { Prisma } from "@prisma/client";
import { noticeFor, scopesFor, type EventContext, type EventKey } from "@/lib/events";
import { announce } from "./live";
import { notifyAll, type NotifyInput } from "./notifications";

/**
 * Says "this happened" through the one event map: writes each audience's notification and nudges everyone who has to look
 * again, inside the caller's transaction. Status changes do not come through here: they go through applyTransition.
 */
export async function emit(tx: Prisma.TransactionClient, key: EventKey, c: EventContext & { adminIds?: string[] }, extra: Record<string, unknown> = {}): Promise<void> {
  const entries: NotifyInput[] = [];
  const renter = noticeFor(key, "renter", c, extra);
  if (renter && c.renterId) entries.push({ userId: c.renterId, type: renter.type, payload: renter.payload as Prisma.InputJsonObject });
  const admin = noticeFor(key, "admin", c, extra);
  if (admin) {
    const ids = c.adminIds ?? (await tx.user.findMany({ where: { role: "HOUSE_ADMIN", status: "ACTIVE", ...(c.houseId ? { houseId: c.houseId } : {}) }, select: { id: true } })).map((u) => u.id);
    for (const userId of ids) entries.push({ userId, type: admin.type, payload: admin.payload as Prisma.InputJsonObject });
  }
  await notifyAll(tx, entries);
  await announce(tx, scopesFor(key, c));
}
