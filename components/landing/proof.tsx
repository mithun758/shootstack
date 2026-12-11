import { Lines, Reveal } from "@/components/motion/reveal";
import { Figure } from "@/components/ui/figure";
import { proof } from "@/lib/landing/proof";
import { SectionMeta } from "./section-meta";

export function Proof() {
  const p = proof();
  const hair = { stroke: "var(--fg-muted)", strokeWidth: 1, vectorEffect: "non-scaling-stroke" as const };
  return (
    <section id="proof" aria-labelledby="proof-h" className="inv relative">
      <SectionMeta n={2} name="Proof" />
      <div className="mx-auto grid max-w-[1600px] gap-16 px-5 py-24 md:px-8 md:py-36 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center">
        <div>
          <p className="mono text-fg-muted" data-reveal="up">02 · Proof</p>
          <h2 id="proof-h" className="display mt-6 text-[clamp(34px,5vw,72px)]"><Lines lines={["Deposits back in", "minutes, not weeks."]} /></h2>
          <p className="mt-6 max-w-[40ch] text-[17px] text-fg-muted" data-reveal="up">The deposit is held against the item, not the person. When the return scan is checked, it is released in the same sitting.</p>
          <Reveal className="mt-12" delay={0.1}>
            <Figure text={String(p.medianMinutes)} unit="MIN · MEDIAN · DEMO DATA" />
          </Reveal>
          <ul className="mono mt-10 space-y-2" data-reveal="up">
            <li className="flex items-center gap-3 text-fg"><span aria-hidden className="inline-block h-px w-8 bg-[var(--fg-accent)]" />ShootStack release · return scan to deposit back · demo data</li>
            <li className="flex items-center gap-3 text-fg-muted"><span aria-hidden className="inline-block h-px w-8 bg-[var(--fg-muted)]" />Informal refund · days · an assumption, not a measurement</li>
          </ul>
        </div>

        <figure data-reveal="draw" className="min-w-0">
          <svg viewBox={`0 0 ${p.width} ${p.height}`} role="img" className="h-auto w-full"
            aria-label={`Days to get a deposit back. The informal assumption runs from ${p.informal.values[0]} to ${p.lastInformalDays} days. ShootStack, in the demo data, is ${p.lastShootstackMinutes} minutes at the latest and stays flat near zero.`}>
            {p.yTicks.map((t) => (
              <g key={t.label}>
                <line {...hair} x1={p.plot.left - 6} x2={p.plot.left} y1={t.y} y2={t.y} />
                <text x={p.plot.left - 14} y={t.y + 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" fill="var(--fg-muted)">{t.label}</text>
              </g>
            ))}
            <text x={p.plot.left - 14} y={p.plot.top - 10} textAnchor="end" fontFamily="var(--font-mono)" fontSize="10" letterSpacing="2" fill="var(--fg-muted)">DAYS</text>
            <line {...hair} x1={p.plot.left} x2={p.plot.right + 20} y1={p.plot.bottom} y2={p.plot.bottom} />
            <line {...hair} x1={p.plot.left} x2={p.plot.left} y1={p.plot.top} y2={p.plot.bottom} />
            {p.xLabels.map((l) => <text key={l.label} x={l.x} y={p.plot.bottom + 22} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10" letterSpacing="1" fill="var(--fg-muted)">{l.label}</text>)}

            {/* reference: faint and dashed */}
            <path className="draw" pathLength={1} d={p.informal.d} fill="none" stroke="var(--fg-muted)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            {p.informal.points.map((pt, i) => <circle key={i} className="fade-in" cx={pt.x} cy={pt.y} r="3" fill="var(--bg)" stroke="var(--fg-muted)" strokeWidth="1" />)}
            <text className="fade-in" x={p.informal.points.at(-1)!.x + 12} y={p.informal.points.at(-1)!.y + 4} fontFamily="var(--font-mono)" fontSize="11" fill="var(--fg-muted)">≈ {p.lastInformalDays} D</text>

            {/* ShootStack: the accent trace */}
            <path className="draw" pathLength={1} d={p.shootstack.d} fill="none" stroke="var(--fg-accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" style={{ ["--d" as string]: "0.35s" }} />
            {p.shootstack.points.map((pt, i) => <circle key={i} className="fade-in" cx={pt.x} cy={pt.y} r="3.5" fill="var(--fg-accent)" />)}
            <text className="fade-in" x={p.shootstack.points.at(-1)!.x + 12} y={p.shootstack.points.at(-1)!.y - 8} fontFamily="var(--font-mono)" fontSize="11" fill="var(--fg-accent)">{p.lastShootstackMinutes} MIN</text>
          </svg>
          <figcaption className="mono mt-4 text-fg-muted">Same scale, both traces. Four settled orders · demo data</figcaption>
        </figure>
      </div>
    </section>
  );
}
