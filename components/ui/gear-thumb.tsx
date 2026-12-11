import { GearDrawingSvg } from "./gear-image";
import { drawingFor } from "@/lib/gear-models";

/** Kept for older call sites: the drawing for a category. New code uses GearImage. */
export function GearThumb({ category, className }: { category: string; className?: string }) {
  return <GearDrawingSvg drawing={drawingFor(category, "")} className={className} />;
}
