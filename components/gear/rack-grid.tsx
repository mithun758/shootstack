import Image from "next/image";
import Link from "next/link";
import { AddToKit } from "./tray";
import { GearDrawingSvg } from "@/components/ui/gear-image";
import { drawingFor } from "@/lib/gear-models";
import { availabilityLine } from "@/lib/gear-rack";
import { formatInr } from "@/lib/domain/money";
import type { RackEntry } from "@/lib/db/gear-rack";

/** An editorial grid with no cards: the picture in a 4:3 frame, the name, the rate, how many are free, and a text link to add it. */
export function RackGrid({ models, range }: { models: RackEntry[]; range: { from: string; to: string } | null }) {
  if (models.length === 0) return <p className="mono border-t border-line pt-6 text-fg-muted" data-rack-empty>NOTHING MATCHES · CLEAR A FILTER TO SEE MORE</p>;
  return (
    <ul className="grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3" data-rack-grid>
      {models.map((m, n) => {
        const [a, b] = m.images; const line = availabilityLine({ total: m.total, free: m.free, nextFree: m.nextFree, range });
        return (
          <li key={m.modelKey} data-model={m.modelKey} className="group min-w-0 border-t border-line pt-3">
            <Link href={`/gear/item/${m.modelKey}${range ? `?from=${range.from}&to=${range.to}` : ""}`} className="block" aria-label={m.name}>
              <span className="relative flex aspect-[4/3] items-center justify-center border border-line bg-stage" data-gear-image={a ? "photo" : "drawing"}>
                {a ? <>
                  <Image src={a.src.w640} alt={a.alt} width={a.width} height={a.height} sizes="(min-width:1024px) 30vw, (min-width:640px) 45vw, 92vw" priority={n < 3} className={`max-h-full max-w-full object-contain transition-opacity duration-[400ms] ${b ? "group-hover:opacity-0 group-focus-within:opacity-0" : ""}`} />
                  {b && <Image src={b.src.w640} alt="" aria-hidden width={b.width} height={b.height} sizes="(min-width:1024px) 30vw, 45vw" loading="lazy" className="absolute inset-0 m-auto max-h-full max-w-full object-contain opacity-0 transition-opacity duration-[400ms] group-hover:opacity-100 group-focus-within:opacity-100" />}
                </> : <GearDrawingSvg drawing={drawingFor(m.category, m.name)} className="size-[34%]" />}
              </span>
            </Link>
            {a?.attribution && <p className="mono mt-1 text-fg-muted" data-credit>{a.attribution.url ? <a href={a.attribution.url} target="_blank" rel="noopener noreferrer" className="link-draw">{a.attribution.text}</a> : a.attribution.text}</p>}
            <h3 className="display mt-3 text-[22px] font-semibold leading-tight"><Link href={`/gear/item/${m.modelKey}`} className="link-draw">{m.name}</Link></h3>
            <p className="mono tnum mt-1 text-ink-2">{formatInr(m.ratePaise)} / DAY · DEPOSIT {formatInr(m.depositPaise)}</p>
            <p className={`mono mt-1 ${m.free === 0 && range || m.total === 0 ? "text-fg-muted" : "text-ink"}`} data-availability>{line}</p>
            {m.total > 0 && <div className="mt-3"><AddToKit item={{ modelKey: m.modelKey, name: m.name, category: m.category, ratePaise: m.ratePaise, depositPaise: m.depositPaise, image: a ?? null }} /></div>}
          </li>
        );
      })}
    </ul>
  );
}
