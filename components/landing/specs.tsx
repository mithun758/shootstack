import { Lines } from "@/components/motion/reveal";
import { specFacts, type SpecFact } from "@/lib/landing/spec-facts";
import { SectionMeta } from "./section-meta";

function Column({ facts, label }: { facts: SpecFact[]; label: string }) {
  return (
    <dl aria-label={label} className="border-t border-line">
      {facts.map((f, i) => (
        <div key={f.label} data-reveal="up" style={{ ["--d" as string]: `${i * 0.04}s` }} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 border-b border-line py-3.5">
          <dt className="text-[15px] text-ink">{f.label}{f.demo && <span className="mono ml-3 text-accent">Demo data</span>}</dt>
          <dd className="mono tnum text-right text-ink">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Specs() {
  const { left, right } = specFacts();
  return (
    <section id="specs" aria-labelledby="specs-h" className="relative bg-canvas">
      <SectionMeta n={6} name="Specification" />
      <div className="mx-auto max-w-[1600px] px-5 py-24 md:px-8 md:py-36">
        <p className="mono text-fg-muted" data-reveal="up">06 · Specification</p>
        <h2 id="specs-h" className="display mt-6 text-[clamp(34px,5vw,72px)]"><Lines lines={["Built for the shoot,", "not the shop."]} /></h2>
        <p className="mono mt-4 text-fg-muted">Read from the build when this page was made</p>
        <div className="mt-12 grid gap-x-16 gap-y-0 lg:grid-cols-2">
          <Column facts={left} label="Handover and money" />
          <Column facts={right} label="Privacy, payments and the record" />
        </div>
      </div>
    </section>
  );
}
