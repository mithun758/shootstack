import Image from "next/image";
import { getGearImage, type GearItem } from "@/lib/gear-image";
import type { GearDrawing } from "@/lib/gear-models";
import { cn } from "@/lib/utils";

const stroke = { stroke: "var(--ink)", strokeWidth: 1.25, fill: "none", vectorEffect: "non-scaling-stroke" as const };

/** The hairline drawing for each kind of gear. Stands in for a photograph, so there is always something to show. */
export function GearDrawingSvg({ drawing, className }: { drawing: GearDrawing; className?: string }) {
  const art: Record<GearDrawing, React.ReactNode> = {
    camera: <><rect {...stroke} x="6" y="12" width="34" height="22" /><rect {...stroke} x="14" y="7" width="12" height="5" /><circle {...stroke} cx="23" cy="23" r="7" /><circle {...stroke} cx="23" cy="23" r="3" /></>,
    lens: <><rect {...stroke} x="8" y="9" width="30" height="26" /><line {...stroke} x1="14" y1="9" x2="14" y2="35" /><line {...stroke} x1="20" y1="9" x2="20" y2="35" /><line {...stroke} x1="26" y1="9" x2="26" y2="35" /><line {...stroke} x1="38" y1="14" x2="44" y2="14" /><line {...stroke} x1="38" y1="30" x2="44" y2="30" /></>,
    light: <><rect {...stroke} x="9" y="7" width="26" height="22" /><line {...stroke} x1="22" y1="29" x2="22" y2="42" /><line {...stroke} x1="14" y1="42" x2="30" y2="42" /><line {...stroke} x1="35" y1="13" x2="43" y2="9" /><line {...stroke} x1="35" y1="18" x2="44" y2="18" /><line {...stroke} x1="35" y1="23" x2="43" y2="27" /></>,
    gimbal: <><circle {...stroke} cx="23" cy="20" r="11" /><line {...stroke} x1="23" y1="31" x2="23" y2="43" /><rect {...stroke} x="18" y="14" width="10" height="12" /><line {...stroke} x1="12" y1="43" x2="34" y2="43" /></>,
    audio: <><rect {...stroke} x="19" y="6" width="10" height="22" /><path {...stroke} d="M13 22v4a11 11 0 0 0 22 0v-4" /><line {...stroke} x1="24" y1="37" x2="24" y2="43" /><line {...stroke} x1="17" y1="43" x2="31" y2="43" /></>,
    grip: <><line {...stroke} x1="24" y1="8" x2="24" y2="22" /><line {...stroke} x1="24" y1="22" x2="10" y2="42" /><line {...stroke} x1="24" y1="22" x2="38" y2="42" /><line {...stroke} x1="24" y1="22" x2="24" y2="42" /><rect {...stroke} x="17" y="5" width="14" height="5" /></>,
  };
  return <svg viewBox="0 0 48 48" aria-hidden width="48" height="48" className={className}>{art[drawing]}</svg>;
}

/**
 * The picture for an item at a fixed size on the stage ground, with no frame. A photo the admin uploaded, else the keyed
 * product shot (its real size from the manifest, AVIF and WebP chosen by the browser), else a drawing. Never broken, never empty.
 */
export function GearImage({ item, width = 96, aspect = 4 / 3, priority = false, sizes, className, large = false }: {
  item: GearItem; width?: number; aspect?: number; priority?: boolean; sizes?: string; className?: string; large?: boolean;
}) {
  const g = getGearImage(item);
  const height = Math.round(width / aspect);
  const box = cn("relative block shrink-0 bg-stage", className);
  const style = { width, height };
  if (g.kind === "drawing") return <span className={cn(box, "flex items-center justify-center")} style={style} data-gear-image="drawing"><GearDrawingSvg drawing={g.drawing} className="size-[62%]" /></span>;
  if (g.kind === "uploaded") return (
    <span className={box} style={style} data-gear-image="uploaded">
      <Image src={g.src} alt={g.alt} fill sizes={sizes ?? `${width * 2}px`} priority={priority} className="object-contain" />
    </span>
  );
  // A keyed cut-out keeps its own proportions: the box is the fixed frame, the image sits inside it.
  const src = large ? g.src.webp1600 : g.src.webp640;
  const dims = large ? g.full : g.small;
  return (
    <span className={cn(box, "flex items-center justify-center")} style={style} data-gear-image="generated">
      <Image src={src} alt={g.alt} width={dims.width} height={dims.height} sizes={sizes ?? `${width * 2}px`} priority={priority} className="max-h-full max-w-full object-contain" />
    </span>
  );
}
