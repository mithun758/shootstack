"use server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getWhatsAppOptIn, listNotifications, markRead, setWhatsAppOptIn, unreadCount } from "@/lib/db/notifications";

/** Every action reads who is asking from the session. Nothing about identity comes from the browser. */
export async function unreadCountAction(): Promise<number> {
  const u = await getSession();
  return u ? unreadCount(u.id) : 0;
}

export async function loadNotificationsAction() {
  const u = await getSession();
  if (!u) return { items: [], unread: 0, whatsapp: false };
  const [items, unread, whatsapp] = await Promise.all([listNotifications(u.id), unreadCount(u.id), getWhatsAppOptIn(u.id)]);
  return { items, unread, whatsapp };
}

export async function markReadAction(ids?: string[]): Promise<number> {
  const u = await getSession();
  const parsed = z.array(z.string().uuid()).max(100).optional().safeParse(ids);
  return u && parsed.success ? markRead(u.id, parsed.data) : 0;
}

export async function setWhatsAppAction(on: boolean): Promise<boolean> {
  const u = await getSession();
  if (!u) return false;
  await setWhatsAppOptIn(u.id, z.boolean().parse(on));
  return on;
}
