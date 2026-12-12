"use server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { createBriefFromRequirements } from "@/lib/db/requirements-kit";
import { modelByKey } from "@/lib/gear-catalogue";
import { db } from "@/lib/db/client";
import type { WantedItem } from "@/lib/domain/requirements";

const input = z.object({
  items: z.array(z.object({ modelKey: z.string().min(1).max(80), qty: z.number().int().min(1).max(10) })).min(1).max(30),
  range: z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).nullable(),
});

/** A kit built on the rack becomes a draft order, with an empty brief behind it so the rest of the journey is the same. */
export async function createKitFromTrayAction(items: { modelKey: string; qty: number }[], range: { from: string; to: string } | null) {
  const user = await getSession();
  if (!user || user.role !== "CREATOR") return { ok: false as const, message: "Sign in as a renter to build a kit." };
  const p = input.safeParse({ items, range });
  if (!p.success) return { ok: false as const, message: "Something is off with that kit." };
  const wanted: WantedItem[] = [];
  for (const it of p.data.items) {
    const cat = modelByKey(it.modelKey)?.category ?? (await db.item.findFirst({ where: { modelKey: it.modelKey }, select: { category: true } }))?.category;
    if (!cat) continue;
    wanted.push({ category: cat as WantedItem["category"], qty: it.qty, modelKey: it.modelKey });
  }
  if (!wanted.length) return { ok: false as const, message: "Those items are not on the rack any more." };
  const r = await createBriefFromRequirements(user, { text: "", filePath: null, extracted: { light: null }, entered: { items: wanted, dates: p.data.range ? { pickup: p.data.range.from, return: p.data.range.to } : null } });
  return r.ok ? { ok: true as const, briefId: r.briefId } : r;
}
