import "server-only";
import { db } from "./client";

export interface ItemInfo {
  lastHandover: { at: string; condition: "OK" | "DAMAGED"; phase: "PICKUP" | "RETURN" } | null;
  /** The newest defect or usage tip on the passport. Shown as KNOWN QUIRK, so the next renter is not surprised. */
  quirk: { kind: "DEFECT" | "TIP"; text: string; at: string } | null;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** What the passport says about each item, for the item drawer. Two newest entries per item, read in one query. */
export async function itemInfo(itemIds: string[]): Promise<Record<string, ItemInfo>> {
  const out: Record<string, ItemInfo> = Object.fromEntries(itemIds.map((id) => [id, { lastHandover: null, quirk: null }]));
  if (itemIds.length === 0) return out;
  const rows = await db.passportEntry.findMany({ where: { itemId: { in: itemIds }, kind: { in: ["HANDOVER", "DEFECT", "TIP"] } }, orderBy: { createdAt: "desc" }, select: { itemId: true, kind: true, payload: true, createdAt: true } });
  for (const r of rows) {
    const info = out[r.itemId]; const p = (r.payload ?? {}) as Record<string, unknown>;
    if (r.kind === "HANDOVER" && !info.lastHandover) info.lastHandover = { at: str(p.at) || r.createdAt.toISOString(), condition: p.condition === "DAMAGED" ? "DAMAGED" : "OK", phase: p.phase === "PICKUP" ? "PICKUP" : "RETURN" };
    if ((r.kind === "DEFECT" || r.kind === "TIP") && !info.quirk) info.quirk = { kind: r.kind, text: str(p.description) || str(p.text) || str(p.note) || "Noted on the passport", at: r.createdAt.toISOString() };
  }
  return out;
}

export type LineHandling = "PICKED UP" | "RETURNED" | "OK" | "DAMAGE";

/** Once staff start handling a booking, where each of its items has got to. Nothing before that. */
export async function lineHandling(bookingId: string, status: string): Promise<Record<string, LineHandling>> {
  const rows = await db.handover.findMany({ where: { bookingItem: { bookingId } }, select: { bookingItemId: true, type: true, condition: true } });
  const out: Record<string, LineHandling> = {};
  for (const r of rows) {
    if (r.type === "PICKUP" && !out[r.bookingItemId]) out[r.bookingItemId] = "PICKED UP";
    if (r.type === "RETURN") out[r.bookingItemId] = status === "RETURNED_PENDING_INSPECTION" ? "RETURNED" : r.condition === "DAMAGED" ? "DAMAGE" : "OK";
  }
  return out;
}
