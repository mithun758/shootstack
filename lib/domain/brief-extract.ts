/**
 * Reads a brand brief the way a person skims it: the shoot type, how many days, where, what the light is like and
 * what has to be delivered. Rule based and deterministic: the same text always gives the same answer, nothing is
 * sent anywhere, and every field is allowed to come back empty rather than guessed.
 */
export type ShootType = "product" | "interview" | "travel vlog" | "food";

export interface Extracted {
  shootType: ShootType | null;
  days: number | null;
  location: string | null;
  light: string | null;
  deliverables: string[];
}

const TYPE_WORDS: Record<ShootType, string[]> = {
  product: ["product", "unboxing", "launch", "packshot", "pack shot", "hero shot", "e-commerce", "ecommerce", "skincare", "serum", "gadget", "review", "texture"],
  interview: ["interview", "talking head", "talking-head", "podcast", "conversation", "q&a", "q & a", "panel", "testimonial", "founder", "sit-down", "sit down", "lav"],
  "travel vlog": ["travel", "vlog", "trip", "itinerary", "destination", "road trip", "road-trip", "hike", "trek", "homestay", "sightseeing", "day in the life"],
  food: ["food", "recipe", "restaurant", "dish", "menu", "chef", "cafe", "café", "cooking", "kitchen", "plating", "tasting", "bakery"],
};

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const CITIES = ["Bengaluru", "Bangalore", "Mumbai", "Delhi", "New Delhi", "Goa", "Hyderabad", "Chennai", "Pune", "Kochi", "Jaipur", "Kolkata", "Coorg", "Mysuru", "Mysore", "Ooty", "Udaipur", "Ahmedabad", "Chandigarh", "Gokarna", "Hampi", "Pondicherry", "Munnar", "Varkala", "Leh", "Manali", "Rishikesh"];
const LIGHT: [RegExp, string][] = [
  [/golden[- ]hour|sunset|sunrise/i, "Golden hour"],
  [/low[- ]light|night|dim\b|moody|candle|neon/i, "Low light"],
  [/studio (?:lighting|lights)|softbox|three[- ]point|key light|ring light/i, "Studio lighting"],
  [/natural light|daylight|window light|sunlight/i, "Natural light"],
  [/outdoor|outdoors|open air|on location/i, "Outdoor daylight"],
];
const DELIVERABLE_NOUN = "reels?|videos?|shorts?|stills?|photos?|posts?|stories|story|cut-?downs?|edits?|ads?|clips?|episodes?|vlogs?|carousels?|thumbnails?";

const lowerNoWs = (s: string) => s.toLowerCase();

export function extractBrief(text: string): Extracted {
  const t = text.replace(/\r/g, "").trim();
  return { shootType: shootType(t), days: days(t), location: location(t), light: light(t), deliverables: deliverables(t) };
}

function shootType(t: string): ShootType | null {
  const lower = lowerNoWs(t);
  let best: ShootType | null = null; let bestScore = 0;
  for (const [type, words] of Object.entries(TYPE_WORDS) as [ShootType, string[]][]) {
    const score = words.reduce((n, w) => n + (lower.split(w).length - 1), 0);
    if (score > bestScore) { best = type; bestScore = score; }
  }
  return best;
}

function days(t: string): number | null {
  const lower = lowerNoWs(t);
  const words = Object.keys(NUMBER_WORDS).join("|");
  const m = lower.match(new RegExp(`\\b(\\d{1,2}|${words})[- ]day\\b`)) ?? lower.match(new RegExp(`\\b(\\d{1,2}|${words}) (?:shoot |filming )?days\\b`)) ?? lower.match(/(?:shoot|filming) days?\s*[:\-]\s*(\d{1,2})/);
  if (!m) return null;
  const n = NUMBER_WORDS[m[1]] ?? Number(m[1]);
  return Number.isInteger(n) && n >= 1 && n <= 14 ? n : null;
}

function location(t: string): string | null {
  const labelled = t.match(/^\s*(?:location|venue|where|set)\s*[:\-]\s*(.+)$/im);
  if (labelled) return clean(labelled[1]);
  for (const city of CITIES) if (new RegExp(`\\b${city}\\b`, "i").test(t)) return city === "Bangalore" ? "Bengaluru" : city === "Mysore" ? "Mysuru" : city;
  return null;
}

function light(t: string): string | null {
  const labelled = t.match(/^\s*(?:light(?:ing)?)\s*[:\-]\s*(.+)$/im);
  const source = labelled ? labelled[1] : t;
  for (const [re, label] of LIGHT) if (re.test(source)) return label;
  return labelled ? clean(labelled[1]) : null;
}

function deliverables(t: string): string[] {
  const out: string[] = [];
  const add = (s: string) => { const c = clean(s); if (c && !out.some((o) => o.toLowerCase() === c.toLowerCase())) out.push(c); };
  const block = t.match(/deliverables?\s*[:\-]\s*([^\n]*(?:\n[ \t]*[-*•][^\n]*)*)/i);
  if (block) {
    const listed = /\n[ \t]*[-*•]/.test(block[1]); // a bulleted list keeps each line whole; an inline list splits on commas
    (listed ? block[1].split("\n") : block[1].split(/,\s*|;\s*/)).map((l) => l.replace(/^[\s\-*•]+/, "")).filter(Boolean).forEach(add);
  }
  if (!out.length) {
    const re = new RegExp(`\\b(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})\\s*(?:x\\s*)?(?:[\\w-]+\\s){0,2}?(${DELIVERABLE_NOUN})\\b`, "gi");
    for (const m of t.matchAll(re)) add(m[0]);
  }
  return out.slice(0, 5);
}

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/[.;,\s]+$/, "").trim().slice(0, 80);

/** Fields in the order they are shown, with a label and the value as text. Empty ones say so. */
export const FIELD_ORDER = ["shootType", "days", "location", "light", "deliverables"] as const;
export const FIELD_LABEL: Record<(typeof FIELD_ORDER)[number], string> = { shootType: "Shoot type", days: "Days", location: "Location", light: "Light", deliverables: "Deliverables" };
