import { Lines, Reveal } from "@/components/motion/reveal";
import { LensProfile } from "./svg/lens-profile";
import { PASSPORT_ITEM } from "@/prisma/demo-world";
import { SectionMeta } from "./section-meta";

const fmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });

export function Passport() {
  const rows: [string, string][] = [
    ["Serial", PASSPORT_ITEM.serial],
    ["Last handover", `${fmt.format(new Date(PASSPORT_ITEM.lastHandover)).toUpperCase()} · ${PASSPORT_ITEM.lastHandoverNote.toUpperCase()}`],
    ["Condition", PASSPORT_ITEM.condition],
    ["Repairs", PASSPORT_ITEM.repairs.toUpperCase()],
    ["Known quirk", PASSPORT_ITEM.quirk.toUpperCase()],
  ];
  return (
    <section id="passport" aria-labelledby="passport-h" className="relative bg-stage">
      <SectionMeta n={4} name="Passport" />
      <div className="mx-auto grid max-w-[1600px] gap-14 px-5 py-24 md:px-8 md:py-36 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] lg:items-center">
        <div>
          <p className="mono text-fg-muted" data-reveal="up">04 · Gear passport</p>
          <h2 id="passport-h" className="display mt-6 text-[clamp(34px,5vw,72px)]"><Lines lines={["Every item carries", "a passport."]} /></h2>
          <p className="mt-6 max-w-[42ch] text-[17px] text-ink-2" data-reveal="up">Each handover and each defect is written to the item, in order, and never edited or deleted. The next renter sees the same record the house does.</p>
          <Reveal as="dl" className="mt-10 border-t border-line">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_minmax(0,1fr)] items-baseline gap-x-4 border-b border-line py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                <dt className="mono text-accent">{k}</dt>
                <dd className="mono tnum text-right text-ink">{v}</dd>
              </div>
            ))}
          </Reveal>
          <p className="mono mt-3 text-fg-muted">{PASSPORT_ITEM.name} · demo data</p>
        </div>
        <div className="min-w-0"><LensProfile className="h-auto w-full" /></div>
      </div>
    </section>
  );
}
