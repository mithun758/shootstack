import "server-only";
import { after } from "next/server";
import type { Prisma, PrismaClient } from "@prisma/client";
import { db as client } from "@/lib/db/client";
import { channelFor } from "@/lib/events";

type Db = PrismaClient | Prisma.TransactionClient;

function secret(): string {
  const s = process.env.AUTH_DEV_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_DEV_SECRET is not set");
  return s;
}

/** One statement: every scope's counter goes up by one, or starts at one. Inside the caller's transaction, so it is atomic with the change. */
export async function bump(db: Db, scopes: string[]): Promise<void> {
  const unique = [...new Set(scopes.filter(Boolean))];
  if (unique.length === 0) return;
  await db.$executeRaw`INSERT INTO "LiveVersion" ("scope", "version") SELECT s, 1 FROM unnest(${unique}::text[]) AS s ON CONFLICT ("scope") DO UPDATE SET "version" = "LiveVersion"."version" + 1`;
}

export async function versionsOf(scopes: string[], db: Db = client): Promise<Record<string, number>> {
  const rows = await db.liveVersion.findMany({ where: { scope: { in: scopes } } });
  return Object.fromEntries(scopes.map((s) => [s, rows.find((r) => r.scope === s)?.version ?? 0]));
}

export const channelsOf = (scopes: string[]): Record<string, string> => Object.fromEntries(scopes.map((s) => [s, channelFor(s, secret())]));

/**
 * A ping on each scope's channel after the response has gone out. It carries nothing, and it is only a nudge: if it is
 * lost, the page's polling finds the change anyway.
 */
function schedulePing(scopes: string[]) {
  const send = async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return;
    const channels = Object.values(channelsOf(scopes));
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages: channels.map((topic) => ({ topic, event: "ping", payload: {}, private: false })) }),
      signal: AbortSignal.timeout(1500),
    }).catch(() => undefined);
  };
  try { after(() => send().then(() => undefined, () => undefined)); } catch { /* outside a request: polling covers it */ }
}

/** Tell these audiences to look again: bump their counters now (in the transaction) and nudge their open pages after. */
export async function announce(db: Db, scopes: string[]): Promise<void> {
  await bump(db, scopes);
  schedulePing(scopes);
}
