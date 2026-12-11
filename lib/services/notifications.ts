import "server-only";
import { after } from "next/server";
import type { Prisma, PrismaClient } from "@prisma/client";
import { db as client } from "@/lib/db/client";
import { render, whatsappText, type NotificationType, type Payload } from "@/lib/domain/notifications";
import { getWhatsApp } from "./whatsapp";
import { announce } from "./live";
import { scope } from "@/lib/events";

export type { NotificationType } from "@/lib/domain/notifications";
export interface NotifyInput { userId: string; type: NotificationType; payload: Prisma.InputJsonObject }
type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Everything that tells a person something goes through here.
 *
 * Each notification is written twice, in one query: an IN_APP row they read in the app, and a WHATSAPP row that
 * waits in an outbox. Writing them inside the same transaction as the change means a rolled-back change never
 * sends a message, and a committed one never loses it. The outbox is delivered after commit (see flushOutbox).
 */
export async function notifyAll(db: Db, entries: NotifyInput[]): Promise<void> {
  if (entries.length === 0) return;
  await db.notification.createMany({ data: entries.flatMap((e) => [{ userId: e.userId, type: e.type, payload: e.payload, channel: "IN_APP" as const }, { userId: e.userId, type: e.type, payload: e.payload, channel: "WHATSAPP" as const }]) });
  await announce(db, [...new Set(entries.map((e) => scope.user(e.userId)))]); // whoever is told is also nudged to look again
  scheduleFlush();
}

export const notify = (db: Db, input: NotifyInput) => notifyAll(db, [input]);
export const notifyMany = (db: Db, userIds: string[], type: NotificationType, payload: Prisma.InputJsonObject) => notifyAll(db, [...new Set(userIds)].map((userId) => ({ userId, type, payload })));

/** Deliver after the response has gone out, so no one waits on WhatsApp. Outside a request (cron, tests) the next flush picks it up. */
function scheduleFlush() {
  try { after(() => flushOutbox().then(() => undefined, () => undefined)); } catch { /* not in a request: the scheduled job flushes */ }
}

const MAX_ATTEMPTS = 5;
/** A row being sent is marked "sending:<time>". Another flush leaves it alone for two minutes, then assumes the sender died and tries again. */
const LEASE = "sending:";
const LEASE_MS = 120_000;
const leased = (lastError: string | null, now: number) => !!lastError?.startsWith(LEASE) && now - Number(lastError.slice(LEASE.length)) < LEASE_MS;
export interface FlushResult { sent: number; skipped: number; failed: number }

/**
 * Sends waiting WhatsApp messages. Only people who opted in are messaged; for everyone else the row is closed as skipped.
 * A failure is recorded and retried on the next run, up to five times, so a provider outage loses nothing.
 */
export async function flushOutbox(o: { limit?: number; userIds?: string[] } = {}): Promise<FlushResult> {
  const out: FlushResult = { sent: 0, skipped: 0, failed: 0 };
  const rows = await client.notification.findMany({
    where: { channel: "WHATSAPP", sentAt: null, attempts: { lt: MAX_ATTEMPTS }, ...(o.userIds ? { userId: { in: o.userIds } } : {}) },
    orderBy: { createdAt: "asc" }, take: o.limit ?? 50, include: { user: { select: { phone: true, whatsappOptIn: true } } },
  });
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  for (const row of rows) {
    // One bad row must never stop the rest from going out, so every row is handled on its own.
    try {
      if (leased(row.lastError, Date.now())) continue; // another flush is sending this one right now
      // Claim the row, so two overlapping flushes never send the same message twice: only the one that changes it wins.
      const claimed = await client.notification.updateMany({ where: { id: row.id, sentAt: null, attempts: row.attempts, lastError: row.lastError }, data: { attempts: { increment: 1 }, lastError: `${LEASE}${Date.now()}` } });
      if (claimed.count !== 1) continue;
      if (!row.user.whatsappOptIn) { await client.notification.updateMany({ where: { id: row.id }, data: { sentAt: new Date(), lastError: "skipped: no consent" } }); out.skipped++; continue; }
      try {
        const r = render(row.type as NotificationType, row.payload as Payload);
        await getWhatsApp().send({ to: row.user.phone, title: r.title, body: r.body, link: `${origin}${r.href}` });
        await client.notification.updateMany({ where: { id: row.id }, data: { sentAt: new Date(), lastError: null } });
        out.sent++;
      } catch (e) {
        await client.notification.updateMany({ where: { id: row.id }, data: { lastError: (e instanceof Error ? e.message : "failed").slice(0, 200) } });
        out.failed++;
      }
    } catch {
      out.failed++; // the row went away or the database blinked; the next run starts clean
    }
  }
  return out;
}

export { whatsappText };
