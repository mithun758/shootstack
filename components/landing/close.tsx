import { Lines } from "@/components/motion/reveal";
import { PillLink } from "@/components/ui/button";
import { SectionMeta } from "./section-meta";

export function Close() {
  return (
    <section id="start" aria-labelledby="close-h" className="inv relative overflow-clip">
      <SectionMeta n={7} name="Start" />
      <div className="mx-auto max-w-[1600px] px-5 pt-24 md:px-8 md:pt-36">
        <div className="flex flex-wrap items-end justify-between gap-10">
          <div>
            <h2 id="close-h" className="display text-[clamp(40px,7vw,104px)] leading-[0.92]"><Lines lines={["Brief us.", "We’ll stack the kit."]} /></h2>
            <p className="mono mt-6 text-fg-muted" data-reveal="up">Pilot 01 · Bengaluru · Gear for paid shoots</p>
          </div>
          <div className="flex flex-wrap gap-3" data-reveal="up">
            <PillLink variant="primary" size="lg" href="/brief">Start a shoot</PillLink>
            <PillLink variant="secondary" size="lg" href="#how">See how it works</PillLink>
          </div>
        </div>
        <div className="mono mt-24 flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-line py-4 text-fg-muted">
          <span>© 2026 ShootStack</span><span>Bengaluru · Pilot 01</span><span>Figures marked demo data are seeded</span><a href="/credits" className="link-draw inline-flex min-h-11 items-center">Picture credits</a>
          <span className="ml-auto tnum">BLR 12.97°N 77.59°E</span>
        </div>
      </div>
      <p aria-hidden className="wordmark" data-reveal="clip">{[..."SHOOTSTACK"].map((c, i) => <span key={i}>{c}</span>)}</p>
    </section>
  );
}
