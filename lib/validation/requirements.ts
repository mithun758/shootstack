import { z } from "zod";
import { CATEGORIES, parseItems, type Entered, type WantedItem } from "@/lib/domain/requirements";
import { SHOOT_TYPES } from "@/lib/validation/creator";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "") || v === null || v === undefined;
const num = (max: number) => z.preprocess((v) => (blank(v) ? undefined : Number(v)), z.number().int().min(1).max(max).optional());
const text = (max: number) => z.preprocess((v) => (blank(v) ? undefined : String(v).trim()), z.string().max(max).optional());
const dateKey = z.preprocess((v) => (blank(v) ? undefined : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional());

const schema = z.object({
  shootType: z.preprocess((v) => (blank(v) ? undefined : v), z.enum(SHOOT_TYPES).optional()),
  pickup: dateKey, return: dateKey, days: num(30),
  city: text(80), setting: z.preprocess((v) => (blank(v) ? undefined : v), z.enum(["studio", "outdoor"]).optional()),
  itemsText: text(300),
  budget: z.preprocess((v) => (blank(v) ? undefined : Number(String(v).replace(/[,₹\s]/g, ""))), z.number().min(100).max(10_000_000).optional()),
  crew: num(30),
  deliverableKind: z.preprocess((v) => (blank(v) ? undefined : v), z.enum(["photo", "video", "both"]).optional()),
  resolution: z.preprocess((v) => (blank(v) ? undefined : v), z.enum(["1080p", "4K", "6K", "8K"]).optional()),
});

export type EnteredResult = { ok: true; entered: Entered } | { ok: false; message: string };

/** The requirements form, as the person filled it. Empty fields stay empty: "I did not say" is a real answer. */
export function parseEntered(form: { get(name: string): unknown; getAll(name: string): unknown[] }): EnteredResult {
  const raw = Object.fromEntries(["shootType", "pickup", "return", "days", "city", "setting", "itemsText", "budget", "crew", "deliverableKind", "resolution"].map((k) => [k, form.get(k)]));
  const p = schema.safeParse(raw);
  if (!p.success) return { ok: false, message: p.error.issues[0]?.message ? `Check the ${String(p.error.issues[0].path[0])} you entered.` : "Check the details you entered." };
  const d = p.data;
  if ((d.pickup && !d.return) || (!d.pickup && d.return)) return { ok: false, message: "Enter both a pickup and a return date, or neither." };
  if (d.pickup && d.return && d.return <= d.pickup) return { ok: false, message: "The return date needs to be after the pickup date." };
  const cats = form.getAll("categories").filter((c): c is string => typeof c === "string" && (CATEGORIES as string[]).includes(c));
  const items: WantedItem[] = [...parseItems(d.itemsText ?? "")];
  for (const c of cats) if (!items.some((i) => i.category === c)) items.push({ category: c as WantedItem["category"], qty: 1 });
  const entered: Entered = {
    shootType: d.shootType ?? null, dates: d.pickup && d.return ? { pickup: d.pickup, return: d.return } : null, days: d.days ?? null,
    city: d.city ?? null, setting: d.setting ?? null, items: items.length ? items : null, itemsText: d.itemsText ?? null,
    budgetPaise: d.budget ? Math.round(d.budget * 100) : null, crew: d.crew ?? null, deliverableKind: d.deliverableKind ?? null, resolution: d.resolution ?? null,
  };
  return { ok: true, entered };
}

export const hasAnyEntered = (e: Entered) => Object.values(e).some((v) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0));
