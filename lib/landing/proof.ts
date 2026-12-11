import { DEMO_ORDERS, INFORMAL_REFUND_DAYS, releaseMinutes } from "@/prisma/demo-world";

export interface Trace { d: string; points: { x: number; y: number }[]; values: number[] }
export interface Proof {
  width: number; height: number; plot: { left: number; right: number; top: number; bottom: number };
  yTicks: { y: number; label: string }[]; xLabels: { x: number; label: string }[];
  informal: Trace; shootstack: Trace; medianMinutes: number; lastInformalDays: number; lastShootstackMinutes: number;
}

/**
 * Two traces on the SAME scale, in days. The informal series is a labelled assumption; the ShootStack series is the
 * return-scan-to-release time of each settled demo order, converted to days. On this scale it is nearly flat,
 * which is the whole claim, so nothing is exaggerated to make it so.
 */
export function proof(width = 640, height = 380): Proof {
  const plot = { left: 56, right: width - 90, top: 24, bottom: height - 56 };
  const settled = DEMO_ORDERS.filter((o) => o.returnedAt && o.releasedAt);
  const minutes = releaseMinutes();
  const shootstackDays = minutes.map((m) => m / 1440);
  const informal = INFORMAL_REFUND_DAYS.slice(0, settled.length);
  const max = Math.ceil(Math.max(...informal, ...shootstackDays) / 10) * 10;
  const x = (i: number) => plot.left + (i / Math.max(1, settled.length - 1)) * (plot.right - plot.left);
  const y = (days: number) => plot.bottom - (days / max) * (plot.bottom - plot.top);
  const f = (n: number) => Number(n.toFixed(1));
  const trace = (vals: number[]): Trace => {
    const points = vals.map((v, i) => ({ x: f(x(i)), y: f(y(v)) }));
    return { points, values: vals, d: points.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ") };
  };
  const sorted = [...minutes].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return {
    width, height, plot,
    yTicks: Array.from({ length: max / 10 + 1 }, (_, i) => ({ y: f(y(i * 10)), label: String(i * 10) })),
    xLabels: settled.map((o, i) => ({ x: f(x(i)), label: o.code })),
    informal: trace(informal), shootstack: trace(shootstackDays),
    medianMinutes: sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2,
    lastInformalDays: informal[informal.length - 1], lastShootstackMinutes: minutes[minutes.length - 1],
  };
}
