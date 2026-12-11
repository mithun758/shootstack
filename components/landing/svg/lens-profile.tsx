import { FRONT_ELEMENT, drawLens } from "@/lib/landing/lens-geometry";

const f = (n: number) => Number(n.toFixed(1));

/**
 * A 24-70 mm zoom lens in side profile, to scale. Hairline construction geometry, accent points of interest with
 * leaders out to mono labels, and one outline that draws itself in when the figure enters the viewport.
 */
export function LensProfile({ className }: { className?: string }) {
  const d = drawLens(5);
  const { steps, axisY, mm } = d;
  const seg = (k: string) => steps.find((s) => s.key === k)!;
  const hair = { stroke: "var(--ink)", strokeWidth: 1, fill: "none", vectorEffect: "non-scaling-stroke" as const };
  const left = steps[0].x0, right = steps[steps.length - 1].x1;
  const frontElementX = right - mm(FRONT_ELEMENT.recessMm);

  const pois = [
    { id: "MOUNT", x: seg("mount").x0 + mm(2), y: seg("mount").top, lx: seg("mount").x0 + mm(2) - 10, ly: 70, anchor: "end" as const, note: "E-MOUNT" },
    { id: "ZOOM RING", x: (seg("zoom").x0 + seg("zoom").x1) / 2, y: seg("zoom").top, lx: seg("zoom").x0 - 40, ly: 40, anchor: "start" as const, note: "24-70 MM" },
    { id: "FOCUS RING", x: (seg("focus").x0 + seg("focus").x1) / 2, y: seg("focus").bottom, lx: (seg("focus").x0 + seg("focus").x1) / 2 + 12, ly: d.height - 40, anchor: "start" as const, note: "WITH SCALE" },
    { id: "FRONT ELEMENT", x: frontElementX, y: axisY - mm(FRONT_ELEMENT.diameterMm) / 2, lx: right - 150, ly: 100, anchor: "start" as const, note: `Ø ${FRONT_ELEMENT.diameterMm} MM` },
  ];

  return (
    <svg viewBox={`0 0 ${d.width} ${d.height}`} role="img" aria-label={`A ${d.lengthMm} millimetre by ${d.maxDiameterMm} millimetre zoom lens, drawn to scale, with its mount, zoom ring, focus ring and front element marked`} className={className} data-reveal="draw">
      {/* construction: centre line, step lines and the cone of the front element */}
      <line {...hair} stroke="var(--rule-strong)" strokeDasharray="14 4 2 4" x1={left - 30} y1={axisY} x2={right + 40} y2={axisY} />
      {steps.slice(1).map((s) => <line key={s.key} {...hair} stroke="var(--rule)" strokeDasharray="2 4" x1={s.x0} y1={d.height - 120} x2={s.x0} y2={120} />)}
      <line {...hair} strokeDasharray="2 4" x1={frontElementX} y1={axisY - mm(FRONT_ELEMENT.diameterMm) / 2} x2={frontElementX} y2={axisY + mm(FRONT_ELEMENT.diameterMm) / 2} />
      <rect {...hair} strokeDasharray="4 3" x={frontElementX} y={axisY - mm(FRONT_ELEMENT.diameterMm) / 2} width={right - frontElementX} height={mm(FRONT_ELEMENT.diameterMm)} />

      {/* ribs */}
      {steps.flatMap((s) => s.ribs.map((x) => <line key={`${s.key}${x}`} {...hair} className="fade-in" x1={f(x)} y1={s.top + 4} x2={f(x)} y2={s.bottom - 4} />))}

      {/* the outline: one path, heavier than everything else, drawing itself in */}
      <path className="draw" pathLength={1} d={d.outline} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="miter" vectorEffect="non-scaling-stroke" />

      {/* dimensions */}
      <g className="fade-in">
        <line {...hair} x1={left} y1={d.height - 84} x2={right} y2={d.height - 84} />
        <line {...hair} x1={left} y1={d.height - 92} x2={left} y2={d.height - 76} /><line {...hair} x1={right} y1={d.height - 92} x2={right} y2={d.height - 76} />
        <text x={(left + right) / 2} y={d.height - 62} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2" fill="var(--ink)">{d.lengthMm} MM</text>
        <line {...hair} x1={right + 56} y1={axisY - mm(d.maxDiameterMm) / 2} x2={right + 56} y2={axisY + mm(d.maxDiameterMm) / 2} />
        <line {...hair} x1={right + 48} y1={axisY - mm(d.maxDiameterMm) / 2} x2={right + 64} y2={axisY - mm(d.maxDiameterMm) / 2} /><line {...hair} x1={right + 48} y1={axisY + mm(d.maxDiameterMm) / 2} x2={right + 64} y2={axisY + mm(d.maxDiameterMm) / 2} />
        <text x={right + 82} y={axisY} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2" fill="var(--ink)" transform={`rotate(90 ${right + 82} ${axisY})`} textAnchor="middle">Ø {d.maxDiameterMm} MM</text>
      </g>

      {/* points of interest */}
      <g className="fade-in">
        {pois.map((p) => (
          <g key={p.id}>
            <line stroke="var(--fg-accent)" strokeWidth="1" vectorEffect="non-scaling-stroke" x1={f(p.x)} y1={f(p.y)} x2={f(p.x)} y2={p.ly + 8} />
            <line stroke="var(--fg-accent)" strokeWidth="1" vectorEffect="non-scaling-stroke" x1={f(p.x)} y1={p.ly + 8} x2={f(p.lx)} y2={p.ly + 8} />
            <circle cx={f(p.x)} cy={f(p.y)} r="4" fill="var(--fg-accent)" />
            <text x={f(p.lx)} y={p.ly - 6} textAnchor={p.anchor} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="2" fill="var(--fg-accent)">{p.id}</text>
            <text x={f(p.lx)} y={p.ly + 24} textAnchor={p.anchor} fontFamily="var(--font-mono)" fontSize="10" letterSpacing="2" fill="var(--fg-muted)">{p.note}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
