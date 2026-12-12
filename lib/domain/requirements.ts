import { GEAR_CATALOGUE } from "@/lib/gear-catalogue";

/**
 * What the shoot needs, and where each value came from. For every field the order is the same:
 *   1. what the customer entered,  2. what we read from their brief,  3. a default worked out from the shoot type and the rest.
 * Pure, so the same inputs always give the same answer and every rule can be tested.
 */
export type Origin = "ENTERED" | "FROM_BRIEF" | "ASSUMED";
export interface Field<T> { value: T; origin: Origin }

export type Category = "CAMERA" | "LENS" | "LIGHTING" | "GIMBAL" | "AUDIO";
export const CATEGORIES: Category[] = ["CAMERA", "LENS", "LIGHTING", "GIMBAL", "AUDIO"];
export interface WantedItem { category: Category; qty: number; modelKey?: string }
export type DeliverableKind = "photo" | "video" | "both";
export type Setting = "studio" | "outdoor";
export interface DateRange { pickup: string; return: string } // YYYY-MM-DD, IST days

/** What the customer typed into the form. Every field is optional; an empty one means "I did not say". */
export interface Entered {
  shootType?: string | null;
  dates?: DateRange | null; days?: number | null;
  city?: string | null; setting?: Setting | null;
  items?: WantedItem[] | null; itemsText?: string | null;
  budgetPaise?: number | null; crew?: number | null;
  deliverableKind?: DeliverableKind | null; resolution?: string | null;
}
/** What we read out of the brief text. */
export interface FromBrief {
  shootType?: string | null; days?: number | null; city?: string | null; setting?: Setting | null;
  items?: WantedItem[] | null; budgetPaise?: number | null; crew?: number | null;
  deliverableKind?: DeliverableKind | null; resolution?: string | null;
}
export interface Defaults { houseCity: string; templateItems: WantedItem[] }

export interface Resolved {
  shootType: Field<string | null>;
  dates: Field<DateRange | null>;
  days: Field<number>;
  city: Field<string>;
  setting: Field<Setting | null>;
  items: Field<WantedItem[]>;
  budgetPaise: Field<number | null>;
  crew: Field<number>;
  deliverableKind: Field<DeliverableKind>;
  resolution: Field<string | null>;
}

const has = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined && !(typeof v === "string" && v.trim() === "") && !(Array.isArray(v) && v.length === 0);
const pick = <T>(entered: T | null | undefined, brief: T | null | undefined, fallback: T): Field<T> =>
  has(entered) ? { value: entered, origin: "ENTERED" } : has(brief) ? { value: brief, origin: "FROM_BRIEF" } : { value: fallback, origin: "ASSUMED" };

/** Whole days between two IST dates, counting the return day as the day it is back (so 14 → 16 is 2 days, never fewer than 1). */
export function daysBetween(r: DateRange): number {
  const d = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.max(1, Math.round((d(r.return) - d(r.pickup)) / 86_400_000));
}

const DEFAULT_DAYS: Record<string, number> = { product: 1, food: 1, interview: 1, "travel vlog": 3 };
export const defaultDays = (shootType: string | null) => (shootType ? DEFAULT_DAYS[shootType] ?? 1 : 1);
const DEFAULT_CREW: Record<string, number> = { product: 1, food: 2, interview: 2, "travel vlog": 1 };
const DEFAULT_KIND: Record<string, DeliverableKind> = { product: "both", food: "both", interview: "video", "travel vlog": "video" };

export function resolveRequirements(entered: Entered, brief: FromBrief, defaults: Defaults): Resolved {
  const shootType = pick<string | null>(entered.shootType, brief.shootType, null);
  const type = shootType.value;

  // Dates, if given, decide the days. Otherwise days come from the customer, then the brief, then the shoot type.
  const dates = pick<DateRange | null>(entered.dates, null, null);
  const days: Field<number> = has(entered.dates) ? { value: daysBetween(entered.dates!), origin: "ENTERED" } : pick(entered.days, brief.days, defaultDays(type));

  const fromText = has(entered.itemsText) ? parseItems(entered.itemsText!) : [];
  const items: Field<WantedItem[]> = has(entered.items) ? { value: entered.items!, origin: "ENTERED" } : fromText.length ? { value: fromText, origin: "ENTERED" } : pick<WantedItem[]>(null, brief.items, defaults.templateItems);

  return {
    shootType, dates, days,
    city: pick<string>(entered.city, brief.city, defaults.houseCity),
    setting: pick<Setting | null>(entered.setting, brief.setting, null),
    items,
    budgetPaise: pick<number | null>(entered.budgetPaise, brief.budgetPaise, null),
    crew: pick<number>(entered.crew, brief.crew, type ? DEFAULT_CREW[type] ?? 1 : 1),
    deliverableKind: pick<DeliverableKind>(entered.deliverableKind, brief.deliverableKind, type ? DEFAULT_KIND[type] ?? "video" : "video"),
    resolution: pick<string | null>(entered.resolution, brief.resolution, null),
  };
}

// ───────────────────────── Reading free text ─────────────────────────
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const CATEGORY_WORDS: [RegExp, Category][] = [
  [/\b(cameras?|camera bod(?:y|ies)|cinema cameras?)\b/, "CAMERA"],
  [/\b(lenses|lens|zooms?|primes?)\b/, "LENS"],
  [/\b(lights?|lighting|led panels?|softbox(?:es)?|tubes?)\b/, "LIGHTING"],
  [/\b(gimbals?|stabili[sz]ers?|steadicams?)\b/, "GIMBAL"],
  [/\b(mics?|microphones?|audio|sound|recorders?|lavs?|lavaliers?)\b/, "AUDIO"],
];

/** "two lights and a gimbal" → 2 lighting, 1 gimbal. Also finds a named model ("Aputure 300d"). Empty when nothing is recognised. */
export function parseItems(text: string): WantedItem[] {
  const t = text.toLowerCase();
  const out: WantedItem[] = [];
  // A model is named when one of its search terms appears. "DJI RS 3 Pro" also contains "DJI RS 3", so the longer name wins.
  const hits = GEAR_CATALOGUE.map((m) => ({ m, term: [...m.terms, m.name].map((x) => x.toLowerCase()).filter((x) => t.includes(x)).sort((a, b) => b.length - a.length)[0] })).filter((h) => h.term);
  for (const h of hits) {
    if (hits.some((o) => o !== h && o.term.length > h.term.length && o.term.includes(h.term))) continue;
    out.push({ category: h.m.category, qty: 1, modelKey: h.m.key });
  }
  const namedCats = new Set(out.map((o) => o.category));
  for (const part of t.split(/,|;|\band\b|\bplus\b|\bwith\b|&/)) {
    const q = part.match(/\b(\d{1,2}|a|an|one|two|three|four|five|six)\b/);
    for (const [re, cat] of CATEGORY_WORDS) {
      if (!re.test(part)) continue;
      if (namedCats.has(cat) && !q) continue; // "Aputure 300d light" is the named light, not another one
      const qty = q ? (NUM[q[1]] ?? Number(q[1])) : 1;
      if (qty < 1 || qty > 20) continue;
      const existing = out.find((o) => o.category === cat && !o.modelKey);
      if (existing) existing.qty = Math.max(existing.qty, qty); else out.push({ category: cat, qty });
      break;
    }
  }
  return out;
}

const RESOLUTIONS: [RegExp, string][] = [[/\b8k\b/i, "8K"], [/\b6k\b/i, "6K"], [/\b(4k|uhd)\b/i, "4K"], [/\b(1080p|full hd|fhd)\b/i, "1080p"]];

/** Reads the extra things a brief may say: budget, crew, photo or video, resolution, items. Every field may come back empty. */
export function readBrief(text: string): FromBrief {
  const t = text.replace(/\r/g, "");
  const budget = t.match(/budget[^\n.]{0,40}?(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d+)?)\s?(k|l|lakh|lakhs)?/i) ?? t.match(/(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d+)?)\s?(k|l|lakh|lakhs)?[^\n.]{0,20}budget/i);
  let budgetPaise: number | null = null;
  if (budget) { let n = parseFloat(budget[1].replace(/,/g, "")); const u = (budget[2] ?? "").toLowerCase(); if (u === "k") n *= 1000; else if (u) n *= 100_000; if (n > 0 && n < 1e8) budgetPaise = Math.round(n * 100); }
  const crewWord = t.match(/\b(?:crew|team)\s+of\s+(\d{1,2}|one|two|three|four|five|six)\b/i) ?? t.match(/\b(\d{1,2}|one|two|three|four|five|six)[- ](?:person|people|member)\s+(?:crew|team)\b/i);
  const crew = crewWord ? (NUM[crewWord[1].toLowerCase()] ?? Number(crewWord[1])) : null;
  const photo = /\b(photos?|stills?|packshots?|photograph)/i.test(t), video = /\b(videos?|reels?|films?|footage|shorts?|clips?|vlogs?|cut-?downs?)\b/i.test(t);
  const deliverableKind: DeliverableKind | null = photo && video ? "both" : photo ? "photo" : video ? "video" : null;
  const resolution = RESOLUTIONS.find(([re]) => re.test(t))?.[1] ?? null;
  const setting: Setting | null = /\b(studio|indoors?)\b/i.test(t) ? "studio" : /\b(outdoors?|on location|open air)\b/i.test(t) ? "outdoor" : null;
  const wanted = t.match(/^\s*(?:gear|kit|equipment|items?)\s*(?:needed|wanted|required)?\s*[:\-]\s*(.+)$/im);
  const items = wanted ? parseItems(wanted[1]) : [];
  return { budgetPaise, crew: crew && crew > 0 && crew <= 30 ? crew : null, deliverableKind, resolution, setting, items: items.length ? items : null };
}

/** The values behind a resolved field, for rows and the one-line summary. */
export function summarise(r: Resolved, typeLabel: string): string {
  const assumed = (Object.values(r) as Field<unknown>[]).filter((f) => f.origin === "ASSUMED" && f.value !== null).length;
  const wanted = r.items.origin === "ENTERED" ? r.items.value.reduce((n, i) => n + i.qty, 0) : 0;
  const bits = [`${r.days.value} ${r.days.value === 1 ? "day" : "days"} in ${r.city.value}`, typeLabel.toLowerCase() + " shoot"];
  if (wanted) bits.push(`${wanted} ${wanted === 1 ? "item" : "items"} requested`);
  return `Built for ${bits.join(", ")}. ${assumed === 0 ? "Nothing assumed." : `${assumed} ${assumed === 1 ? "value" : "values"} assumed.`}`;
}
