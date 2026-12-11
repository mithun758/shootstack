import "server-only";
import { db } from "./client";
import { render, type NotificationType, type Payload, type Tone } from "@/lib/domain/notifications";

export interface NotificationDTO { id: string; title: string; body: string; href: string; tone: Tone; at: string; read: boolean }

/** A person's own in-app notifications, newest first, worded by the one place that owns the wording. */
export async function listNotifications(userId: string, limit = 30): Promise<NotificationDTO[]> {
  const rows = await db.notification.findMany({ where: { userId, channel: "IN_APP" }, orderBy: { createdAt: "desc" }, take: limit });
  return rows.map((r) => {
    const m = render(r.type as NotificationType, r.payload as Payload);
    return { id: r.id, title: m.title, body: m.body, href: m.href, tone: m.tone, at: r.createdAt.toISOString(), read: !!r.readAt };
  });
}

export const unreadCount = (userId: string) => db.notification.count({ where: { userId, channel: "IN_APP", readAt: null } });

/** Marks the person's own notifications read. The user id is in the query, so no one can touch someone else's. */
export async function markRead(userId: string, ids?: string[]): Promise<number> {
  const r = await db.notification.updateMany({ where: { userId, channel: "IN_APP", readAt: null, ...(ids ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
  return r.count;
}

export async function getWhatsAppOptIn(userId: string): Promise<boolean> {
  return (await db.user.findUnique({ where: { id: userId }, select: { whatsappOptIn: true } }))?.whatsappOptIn ?? false;
}
export async function setWhatsAppOptIn(userId: string, on: boolean): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { whatsappOptIn: on } });
  await db.auditLog.create({ data: { actorId: userId, action: on ? "whatsapp.opt_in" : "whatsapp.opt_out", entity: "User", entityId: userId } });
}
