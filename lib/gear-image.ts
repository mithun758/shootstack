import manifestJson from "./gear-images.json";
import { drawingFor, type GearDrawing } from "./gear-models";

export interface Size { width: number; height: number }
/** One keyed product shot: the 1600 px file and the 640 px file, each with its real pixel size. */
export interface ManifestEntry { full: Size; small: Size }
export type GearManifest = Record<string, ManifestEntry>;
const manifest = manifestJson as GearManifest;

export interface GearItem { name: string; category: string; imageKey?: string | null; catalogImagePath?: string | null }

export type GearImage =
  | { kind: "uploaded"; src: string; alt: string }
  | { kind: "generated"; key: string; alt: string; full: Size; small: Size; src: { avif640: string; webp640: string; avif1600: string; webp1600: string } }
  | { kind: "drawing"; drawing: GearDrawing; alt: string };

const publicBase = () => process.env.NEXT_PUBLIC_SUPABASE_URL ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/gear-public/` : "/gear-public/";
export const GEAR_DIR = "/assets/gear";

/**
 * The picture for an item, in one place. In order: a photo the admin uploaded, the keyed product shot for its model,
 * then a hairline drawing of its kind. There is always an answer, so the UI never shows a broken image or an empty box.
 */
export function getGearImage(item: GearItem, manifestOverride: GearManifest = manifest): GearImage {
  const alt = item.name;
  if (item.catalogImagePath) return { kind: "uploaded", src: publicBase() + item.catalogImagePath.replace(/^\/+/, ""), alt };
  const entry = item.imageKey ? manifestOverride[item.imageKey] : undefined;
  if (item.imageKey && entry) {
    const k = item.imageKey;
    return { kind: "generated", key: k, alt, full: entry.full, small: entry.small, src: { avif640: `${GEAR_DIR}/${k}-640.avif`, webp640: `${GEAR_DIR}/${k}-640.webp`, avif1600: `${GEAR_DIR}/${k}-1600.avif`, webp1600: `${GEAR_DIR}/${k}-1600.webp` } };
  }
  return { kind: "drawing", drawing: drawingFor(item.category, item.name), alt };
}
