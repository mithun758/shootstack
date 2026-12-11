/**
 * A 24-70 mm f/2.8 zoom lens in side profile, in real millimetres. The drawing is computed from this table, not
 * drawn by eye: change a number here and the outline, ribs, centre line and dimension lines all follow.
 */
export interface Segment { key: string; label: string; lengthMm: number; diameterMm: number; ribPitchMm?: number }

/** Mount to front. Lengths and diameters follow the published size of a 24-70 mm f/2.8 GM II: about 120 mm by 88 mm. */
export const LENS: Segment[] = [
  { key: "mount", label: "Mount", lengthMm: 4, diameterMm: 62 },
  { key: "rear", label: "Rear barrel", lengthMm: 20, diameterMm: 76 },
  { key: "zoom", label: "Zoom ring", lengthMm: 38, diameterMm: 87, ribPitchMm: 3 },
  { key: "middle", label: "Barrel", lengthMm: 14, diameterMm: 83 },
  { key: "focus", label: "Focus ring", lengthMm: 18, diameterMm: 88, ribPitchMm: 2.5 },
  { key: "front", label: "Front barrel", lengthMm: 22, diameterMm: 83 },
  { key: "thread", label: "Filter thread", lengthMm: 4, diameterMm: 82 },
];

export const FRONT_ELEMENT = { diameterMm: 74, recessMm: 7 };

export interface LensDrawing {
  px: number; width: number; height: number; axisY: number; originX: number;
  lengthMm: number; maxDiameterMm: number;
  outline: string;
  steps: { key: string; label: string; x0: number; x1: number; top: number; bottom: number; ribs: number[] }[];
  mm: (v: number) => number;
}

/** `px` is SVG units per millimetre. The drawing is centred on a horizontal axis. */
export function drawLens(px = 5, margin = { left: 70, right: 110, top: 150, bottom: 150 }): LensDrawing {
  const lengthMm = LENS.reduce((t, s) => t + s.lengthMm, 0);
  const maxDiameterMm = Math.max(...LENS.map((s) => s.diameterMm));
  const mm = (v: number) => v * px;
  const width = margin.left + mm(lengthMm) + margin.right;
  const height = margin.top + mm(maxDiameterMm) + margin.bottom;
  const axisY = margin.top + mm(maxDiameterMm) / 2;

  let x = margin.left;
  const steps = LENS.map((s) => {
    const x0 = x; const x1 = x + mm(s.lengthMm); x = x1;
    const top = axisY - mm(s.diameterMm) / 2; const bottom = axisY + mm(s.diameterMm) / 2;
    const ribs: number[] = [];
    if (s.ribPitchMm) for (let d = s.ribPitchMm; d < s.lengthMm; d += s.ribPitchMm) ribs.push(x0 + mm(d));
    return { key: s.key, label: s.label, x0, x1, top, bottom, ribs };
  });

  // One closed path: along the top from mount to front, down the front face, back along the bottom.
  const f = (n: number) => Number(n.toFixed(2));
  const parts: string[] = [`M${f(steps[0].x0)} ${f(steps[0].top)}`];
  steps.forEach((s, i) => {
    if (i > 0) parts.push(`L${f(s.x0)} ${f(s.top)}`);
    parts.push(`L${f(s.x1)} ${f(s.top)}`);
  });
  const last = steps[steps.length - 1];
  parts.push(`L${f(last.x1)} ${f(last.bottom)}`);
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i];
    parts.push(`L${f(s.x0)} ${f(s.bottom)}`);
    if (i > 0) parts.push(`L${f(steps[i - 1].x1)} ${f(steps[i - 1].bottom)}`);
  }
  parts.push("Z");
  return { px, width, height, axisY, originX: margin.left, lengthMm, maxDiameterMm, outline: parts.join(" "), steps, mm };
}
