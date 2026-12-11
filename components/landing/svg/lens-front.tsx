/**
 * A lens seen front-on. The distance scale ring is its own group so the page can turn it with scroll; everything
 * else holds still. Filled with the ground so the marquee behind it is hidden where the lens is.
 */
/** Trig results can differ in the last digits between the server and the browser, so every computed coordinate is rounded. */
const r2 = (n: number) => Math.round(n * 100) / 100;

export function LensFront({ className, ringRef }: { className?: string; ringRef?: React.Ref<SVGGElement> }) {
  const hair = { stroke: "var(--ink)", strokeWidth: 1, fill: "none", vectorEffect: "non-scaling-stroke" as const };
  const ticks = Array.from({ length: 120 }, (_, i) => i);
  const marks: [number, string][] = [[0, "∞"], [10, "10"], [20, "5"], [30, "3"], [40, "2"], [50, "1.5"], [60, "1"], [80, "0.7"], [100, "0.45"]];
  return (
    <svg viewBox="0 0 600 600" role="img" aria-label="A lens seen from the front, its focus ring turning" className={className} width="600" height="600">
      <circle cx="300" cy="300" r="296" fill="var(--bg)" stroke="var(--ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <g ref={ringRef} style={{ transformOrigin: "300px 300px", transform: "rotate(var(--rot, 0deg))" }}>
        <circle cx="300" cy="300" r="284" {...hair} />
        <circle cx="300" cy="300" r="236" {...hair} />
        {ticks.map((i) => {
          const a = (i * 3 * Math.PI) / 180; const long = i % 10 === 0; const mid = i % 5 === 0;
          const rA = 284; const rB = long ? 258 : mid ? 266 : 273;
          return <line key={i} {...hair} x1={r2(300 + Math.sin(a) * rA)} y1={r2(300 - Math.cos(a) * rA)} x2={r2(300 + Math.sin(a) * rB)} y2={r2(300 - Math.cos(a) * rB)} strokeWidth={long ? 1.5 : 1} />;
        })}
        {marks.map(([i, t]) => {
          const a = (i * 3 * Math.PI) / 180;
          return <text key={i} x={r2(300 + Math.sin(a) * 244)} y={r2(300 - Math.cos(a) * 244 + 4)} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" fill="var(--ink)" transform={`rotate(${i * 3} ${r2(300 + Math.sin(a) * 244)} ${r2(300 - Math.cos(a) * 244)})`}>{t}</text>;
        })}
      </g>
      <circle cx="300" cy="300" r="220" {...hair} />
      <circle cx="300" cy="300" r="196" {...hair} strokeWidth={2} />
      <circle cx="300" cy="300" r="168" {...hair} fill="var(--bg-stage)" />
      <circle cx="300" cy="300" r="132" {...hair} />
      <circle cx="300" cy="300" r="96" {...hair} />
      {/* aperture blades */}
      {Array.from({ length: 9 }, (_, i) => { const a = (i * 40 * Math.PI) / 180; const b = ((i * 40 + 70) * Math.PI) / 180; return <line key={i} {...hair} x1={r2(300 + Math.sin(a) * 96)} y1={r2(300 - Math.cos(a) * 96)} x2={r2(300 + Math.sin(b) * 52)} y2={r2(300 - Math.cos(b) * 52)} />; })}
      <circle cx="300" cy="300" r="14" fill="none" stroke="var(--fg-accent)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      {/* reflections */}
      <path d="M 180 220 A 150 150 0 0 1 250 160" {...hair} />
      <path d="M 196 236 A 130 130 0 0 1 256 186" {...hair} />
    </svg>
  );
}
