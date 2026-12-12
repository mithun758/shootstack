"use client";
import * as React from "react";
import Image from "next/image";
import { GearDrawingSvg } from "@/components/ui/gear-image";
import type { ResolvedImage } from "@/lib/gear-image";
import type { GearDrawing } from "@/lib/gear-models";
import { cn } from "@/lib/utils";

/** A large picture with a hairline strip of thumbnails. Every third-party picture carries its credit under it. */
export function Gallery({ images, drawing, name }: { images: ResolvedImage[]; drawing: GearDrawing; name: string }) {
  const [at, setAt] = React.useState(0);
  const cur = images[at];
  return (
    <div data-gallery>
      <div className="relative flex aspect-[4/3] items-center justify-center border border-line bg-stage" data-gear-image={cur ? "photo" : "drawing"}>
        {cur ? <Image key={cur.id} src={cur.src.w1600} alt={cur.alt} width={cur.width} height={cur.height} sizes="(min-width:1024px) 55vw, 94vw" priority className="max-h-full max-w-full object-contain" /> : <GearDrawingSvg drawing={drawing} className="size-[30%]" />}
      </div>
      {cur?.attribution && <p className="mono mt-2 text-fg-muted" data-credit>{cur.attribution.url ? <a href={cur.attribution.url} target="_blank" rel="noopener noreferrer" className="link-draw">{cur.attribution.text}</a> : cur.attribution.text}</p>}
      {!cur && <p className="mono mt-2 text-fg-muted">DRAWING · NO PHOTO YET FOR {name.toUpperCase()}</p>}
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 border-t border-line pt-3" aria-label="Pictures">
          {images.map((i, n) => (
            <li key={i.id}><button type="button" aria-label={`Picture ${n + 1} of ${images.length}`} aria-current={n === at} onClick={() => setAt(n)} className={cn("flex size-16 items-center justify-center border bg-stage", n === at ? "border-ink" : "border-line")}>
              <Image src={i.src.w640} alt="" width={i.width} height={i.height} sizes="64px" loading="lazy" className="max-h-full max-w-full object-contain" />
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
