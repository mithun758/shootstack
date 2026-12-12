import Link from "next/link";
import { notFound } from "next/navigation";
import { modelDetail, modelGalleries } from "@/lib/db/gear-rack";
import { oftenWith, availabilityLine, dayLabel, rangeLabel } from "@/lib/gear-rack";
import { modelByKey } from "@/lib/gear-catalogue";
import { drawingFor } from "@/lib/gear-models";
import { Gallery } from "@/components/gear/gallery";
import { AddToKit } from "@/components/gear/tray";
import { GearImage } from "@/components/ui/gear-image";
import { HairList, HairRow } from "@/components/ui/hair";
import { Lines } from "@/components/motion/reveal";
import { formatInr } from "@/lib/domain/money";
import { daysBetween } from "@/lib/domain/requirements";
import { IST } from "@/lib/domain/time";

type Sp = Record<string, string | string[] | undefined>;
const dk = (v: string | string[] | undefined) => { const s = Array.isArray(v) ? v[0] : v; return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined; };

export async function generateMetadata({ params }: { params: Promise<{ modelKey: string }> }) {
  const m = modelByKey((await params).modelKey);
  return { title: `${m?.name ?? "Gear"} · ShootStack` };
}

export default async function ModelPage({ params, searchParams }: { params: Promise<{ modelKey: string }>; searchParams: Promise<Sp> }) {
  const { modelKey } = await params; const sp = await searchParams;
  const from = dk(sp.from), to = dk(sp.to);
  const range = from && to && to > from ? { from, to } : null;
  const d = await modelDetail(modelKey, range);
  if (!d) notFound();
  const { entry, notes, days, components, catalogue } = d;
  const drawing = catalogue?.drawing ?? drawingFor(entry.category, entry.name);
  const n = range ? daysBetween({ pickup: range.from, return: range.to }) : 1;
  const withKeys = oftenWith(modelKey);
  const withGal = await modelGalleries(withKeys);
  const withEntries = withKeys.map((k) => ({ key: k, m: modelByKey(k)! })).filter((x) => x.m);
  const today = IST.dateKey(new Date());
  return (
    <>
      <div className="mono mb-6 flex flex-wrap items-center gap-x-4 border-b border-line pb-3 text-fg-muted"><Link href="/gear" className="link-draw text-accent">GEAR</Link><span>{entry.brand.toUpperCase()}</span><span>{entry.category}</span></div>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Gallery images={entry.images} drawing={drawing} name={entry.name} />
        <div className="min-w-0">
          <h1 className="display text-[clamp(32px,4.4vw,64px)] leading-[0.98]" aria-label={entry.name}><Lines lines={[entry.name]} /></h1>
          <p className="mono tnum mt-5 text-[15px]" data-live-price>{formatInr(entry.ratePaise)} / DAY · DEPOSIT {formatInr(entry.depositPaise)}</p>
          {range && <p className="mono tnum mt-1 text-accent" data-range-price>{formatInr(entry.ratePaise * n)} FOR {n} {n === 1 ? "DAY" : "DAYS"} · {rangeLabel(range.from, range.to)}</p>}
          <p className="mono mt-2" data-availability>{availabilityLine({ total: entry.total, free: entry.free, nextFree: entry.nextFree, range })}</p>
          {entry.total > 0 && <div className="mt-6"><AddToKit item={{ modelKey, name: entry.name, category: entry.category, ratePaise: entry.ratePaise, depositPaise: entry.depositPaise, image: entry.images[0] ?? null }} className="text-[13px]" /></div>}

          <h2 className="mono mb-2 mt-10 text-fg-muted">Specs</h2>
          <HairList>
            <HairRow label="Brand">{entry.brand}</HairRow>
            <HairRow label="Kind">{entry.category.charAt(0) + entry.category.slice(1).toLowerCase()}</HairRow>
            <HairRow label="In the box">{components.length ? components.join(", ") : "Body only"}</HairRow>
            <HairRow label="Units">{d.unitCount} across our houses</HairRow>
          </HairList>

          <h2 className="mono mb-2 mt-10 text-fg-muted">Known quirks and tips</h2>
          {notes.length === 0 ? <p className="mono border-t border-line pt-3 text-fg-muted">NOTHING REPORTED ON ANY UNIT</p> : (
            <HairList data-passport-summary>{notes.map((q, i) => <HairRow key={i} label={q.kind === "DEFECT" ? "QUIRK" : "TIP"}>{q.text}<span className="mono ml-3 text-fg-muted">{dayLabel(q.at.slice(0, 10))}</span></HairRow>)}</HairList>
          )}
        </div>
      </div>

      <section aria-labelledby="cal-h" className="mt-16">
        <h2 id="cal-h" className="mono mb-3 text-fg-muted">Next 30 days · units free each day</h2>
        <ol className="grid grid-cols-7 border-l border-t border-line sm:grid-cols-10 lg:grid-cols-[repeat(15,minmax(0,1fr))]" data-calendar>
          {days.map((x) => (
            <li key={x.key} data-day={x.key} data-free={x.free} className={`border-b border-r border-line px-2 py-2 ${x.free === 0 ? "text-fg-muted line-through" : ""} ${x.key === today ? "border-t-2 border-t-accent" : ""}`}>
              <span className="mono block text-fg-muted">{dayLabel(x.key)}</span>
              <span className="mono tnum block text-[15px] text-ink">{x.free}</span>
            </li>
          ))}
        </ol>
      </section>

      {withEntries.length > 0 && (
        <section aria-labelledby="with-h" className="mt-16">
          <h2 id="with-h" className="mono mb-4 text-fg-muted">Often rented with</h2>
          <ul className="grid gap-8 sm:grid-cols-3" data-often-with>
            {withEntries.map(({ key, m }) => (
              <li key={key} className="border-t border-line pt-3"><Link href={`/gear/item/${key}`} className="flex items-center gap-4">
                <GearImage item={m} image={withGal[key]?.[0] ?? null} width={96} framed /><span className="display text-[18px] leading-tight">{m.name}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
