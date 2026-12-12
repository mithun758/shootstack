import { drawingFor, type GearDrawing } from "./gear-models";

/** A GearImage row as the resolver sees it. */
export interface ImageRow {
  id: string; modelKey: string; itemId: string | null; storagePath: string; width: number; height: number;
  source: "UPLOAD" | "WIKIMEDIA" | "UNSPLASH" | "PEXELS" | "PRESS" | "AI"; author: string | null; licence: string | null; sourceUrl: string | null;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED"; isCover: boolean; sortOrder: number;
}

export interface Attribution { text: string; url: string | null }
/** What a screen needs to show one picture: its files, its real size, and who to credit. */
export interface ResolvedImage {
  id: string; alt: string; width: number; height: number;
  src: { w1600: string; w640: string; original: string };
  attribution: Attribution | null;
}

const publicBase = () => (process.env.NEXT_PUBLIC_GEAR_PUBLIC_BASE ? process.env.NEXT_PUBLIC_GEAR_PUBLIC_BASE : process.env.NEXT_PUBLIC_SUPABASE_URL ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/gear-public/` : "/gear-public/");
/** Files for one image live side by side: <base>-1600.webp, <base>-640.webp and the untouched original <base>-orig.<ext>. */
export const imageFiles = (storagePath: string) => ({ w1600: `${storagePath}-1600.webp`, w640: `${storagePath}-640.webp` });

const SOURCE_LABEL = { UPLOAD: "", WIKIMEDIA: "WIKIMEDIA", UNSPLASH: "UNSPLASH", PEXELS: "PEXELS", PRESS: "MANUFACTURER", AI: "AI-GENERATED" } as const;

/** "PHOTO · J. DOE · CC BY-SA 4.0 · WIKIMEDIA". Our own photos need no credit; everyone else's always has one. */
export function attributionFor(r: Pick<ImageRow, "source" | "author" | "licence" | "sourceUrl">): Attribution | null {
  if (r.source === "UPLOAD") return null;
  if (r.source === "AI") return { text: "ILLUSTRATIVE IMAGE · AI-GENERATED · NOT THE EXACT UNIT", url: null };
  const parts = ["PHOTO", (r.author ?? "UNKNOWN").toUpperCase(), (r.licence ?? "").toUpperCase(), SOURCE_LABEL[r.source]].filter(Boolean);
  return { text: parts.join(" · "), url: r.sourceUrl };
}

export function toResolved(r: ImageRow, alt: string): ResolvedImage {
  const f = imageFiles(r.storagePath);
  return { id: r.id, alt, width: r.width, height: r.height, src: { w1600: publicBase() + f.w1600, w640: publicBase() + f.w640, original: publicBase() + r.storagePath }, attribution: attributionFor(r) };
}

export interface GearItemRef { id: string; name: string; category: string; modelKey?: string | null }
export interface ResolvedGear { cover: ResolvedImage | null; gallery: ResolvedImage[]; drawing: GearDrawing }

/**
 * The pictures for an item, in one place: the unit's own approved photos first, then the model's approved gallery with its
 * cover leading, then (when there are none) a drawing of that kind of gear. Anything not APPROVED is never returned, whatever
 * the caller passed in, so a pending or rejected picture cannot reach a customer through this function.
 */
export function getGearImages(item: GearItemRef, rows: ImageRow[]): ResolvedGear {
  const ok = rows.filter((r) => r.status === "APPROVED");
  const byOrder = (a: ImageRow, b: ImageRow) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
  const own = ok.filter((r) => r.itemId === item.id).sort(byOrder);
  const model = ok.filter((r) => r.itemId === null && !!item.modelKey && r.modelKey === item.modelKey).sort((a, b) => Number(b.isCover) - Number(a.isCover) || byOrder(a, b));
  const gallery = [...own, ...model].map((r) => toResolved(r, item.name));
  return { cover: gallery[0] ?? null, gallery, drawing: drawingFor(item.category, item.name) };
}
export const getGearImage = (item: GearItemRef, rows: ImageRow[]): ResolvedImage | null => getGearImages(item, rows).cover;
