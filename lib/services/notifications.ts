import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";

export type NotificationType =
  | "OVERDUE_REMINDER" | "OVERDUE_ALERT" | "NEXT_BOOKING_AT_RISK"
  | "CONCERN_RAISED" | "CONCERN_RESPONDED" | "CONCERN_SETTLED" | "DEPOSIT_RELEASED" | "REFUND_PENDING";

export interface NotifyInput { userId: string; type: NotificationType; payload: Prisma.InputJsonObject }

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Notifications go through this one interface. The in-app channel writes to the database; a WhatsApp
 * channel and status-change hooks join it in a later milestone without changing any caller.
 */
export async function notify(db: Db, input: NotifyInput): Promise<void> {
  await db.notification.create({ data: { userId: input.userId, type: input.type, payload: input.payload, channel: "IN_APP" } });
}

export async function notifyMany(db: Db, userIds: string[], type: NotificationType, payload: Prisma.InputJsonObject): Promise<void> {
  for (const userId of userIds) await notify(db, { userId, type, payload });
}
