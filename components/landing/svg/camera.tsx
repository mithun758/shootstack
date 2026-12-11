/**
 * A cinema camera in side profile as a hairline line drawing, filled with the ground so it hides the letters behind
 * it. Stands in for the keyed product photograph until public/assets/subjects/camera.webp exists.
 */
export function CameraSvg({ className }: { className?: string }) {
  const ink = "var(--ink)";
  const fill = "var(--ground)";
  const sw = { stroke: ink, strokeWidth: 2, fill, vectorEffect: "non-scaling-stroke" as const };
  const hair = { stroke: ink, strokeWidth: 1, fill: "none", vectorEffect: "non-scaling-stroke" as const };
  return (
    <svg viewBox="0 0 940 560" role="img" aria-label="A cinema camera with a prime lens" className={className} width="940" height="560">
      {/* base plate and rods */}
      <rect {...sw} x="330" y="452" width="420" height="22" />
      <rect {...sw} x="120" y="462" width="590" height="12" />
      <rect {...sw} x="120" y="482" width="590" height="12" />
      {/* body */}
      <rect {...sw} x="330" y="190" width="420" height="262" />
      <rect {...sw} x="750" y="226" width="86" height="190" />
      <rect {...sw} x="836" y="250" width="34" height="142" />
      {/* top handle */}
      <rect {...sw} x="420" y="136" width="270" height="22" />
      <rect {...sw} x="438" y="158" width="26" height="32" />
      <rect {...sw} x="646" y="158" width="26" height="32" />
      {/* viewfinder and monitor arm */}
      <rect {...sw} x="520" y="112" width="120" height="24" />
      <rect {...sw} x="640" y="96" width="72" height="40" />
      {/* lens: matte lip, barrel, focus and iris rings */}
      <rect {...sw} x="64" y="196" width="46" height="250" />
      <rect {...sw} x="110" y="226" width="220" height="190" />
      <rect {...sw} x="150" y="216" width="70" height="210" />
      <rect {...sw} x="230" y="222" width="70" height="198" />
      {Array.from({ length: 11 }, (_, i) => <line key={`f${i}`} {...hair} x1={158 + i * 6} y1="222" x2={158 + i * 6} y2="420" />)}
      {Array.from({ length: 10 }, (_, i) => <line key={`i${i}`} {...hair} x1={238 + i * 6.4} y1="228" x2={238 + i * 6.4} y2="414" />)}
      <line {...hair} x1="110" y1="321" x2="64" y2="321" strokeDasharray="4 4" />
      {/* body detail: cheese-plate holes, vents, record button, mount ring */}
      {Array.from({ length: 5 }, (_, r) => Array.from({ length: 9 }, (_, c) => <circle key={`h${r}-${c}`} {...hair} cx={372 + c * 38} cy={222 + r * 30} r="5" />))}
      <rect {...hair} x="340" y="372" width="380" height="64" />
      {Array.from({ length: 12 }, (_, i) => <line key={`v${i}`} {...hair} x1={356 + i * 30} y1="380" x2={356 + i * 30} y2="428" />)}
      <circle {...sw} cx="790" cy="288" r="16" />
      <circle {...hair} cx="790" cy="288" r="6" />
      <rect {...hair} x="758" y="332" width="70" height="52" />
      <line {...hair} x1="330" y1="321" x2="300" y2="321" />
    </svg>
  );
}
