"use client";
import * as React from "react";
import { Odometer, RollingNumber } from "@/components/ui/odometer";
import { SectionMeta } from "./section-meta";

export interface KitView { id: string; label: string; ground: "stage" | "ink" | "accent-deep" | "ground"; ink: "ink" | "ground"; items: string[]; count: number; dayRatePaise: number; depositPaise: number }

/**
 * The whole section repaints when a kit is picked: background and colour glide over 0.7 s, and nothing in here holds
 * a fixed ink. Rules, borders and tints are all taken from currentColor.
 */
export function Kits({ kits }: { kits: KitView[] }) {
  const [id, setId] = React.useState(kits[0].id);
  const kit = kits.find((k) => k.id === id)!;
  const [ground, ink] = [`var(--${kit.ground})`, `var(--${kit.ink})`];
  const rule = "color-mix(in srgb, currentColor 24%, transparent)";

  return (
    <section id="kits" aria-labelledby="kits-h" className="kits relative" style={{ backgroundColor: ground, color: ink }}>
      <SectionMeta n={5} name="Kits" />
      <div className="mx-auto max-w-[1600px] px-5 py-24 md:px-8 md:py-36">
        <p className="mono" data-reveal="up">05 · Kits</p>
        <h2 id="kits-h" className="display mt-6 text-[clamp(34px,5vw,72px)]">Pick the shoot. See the kit.</h2>
        <div role="group" aria-label="Shoot type" className="mt-10 flex flex-wrap gap-3">
          {kits.map((k) => {
            const on = k.id === id;
            return (
              <button key={k.id} type="button" aria-pressed={on} data-ground={k.ground} data-ink={k.ink} data-kit={k.id}
                onClick={(e) => setId(e.currentTarget.dataset.kit!)}
                className="mono min-h-11 rounded-pill border px-6 transition-[background-color,color,border-color] duration-[var(--t-base)] ease-[var(--ease)]"
                style={on ? { backgroundColor: "currentColor", borderColor: "currentColor" } : { borderColor: "currentColor" }}>
                <span style={on ? { color: ground } : undefined}>{k.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-12 grid border-t md:grid-cols-3" style={{ borderColor: rule }}>
          <div className="border-b py-6 md:border-b-0 md:border-r md:pr-8" style={{ borderColor: rule }}>
            <p className="mono">Kit items</p>
            <p className="display fig mt-3 text-[clamp(56px,8vw,112px)]"><RollingNumber value={kit.count} className="items-baseline" /></p>
            <ul className="mono mt-4 space-y-1.5" aria-label={`Items in the ${kit.label} kit`}>{kit.items.map((n) => <li key={n}>{n}</li>)}</ul>
          </div>
          <div className="border-b py-6 md:border-b-0 md:border-r md:px-8" style={{ borderColor: rule }}>
            <p className="mono">Day rate</p>
            <p className="display fig mt-3 text-[clamp(40px,5.4vw,80px)]"><Odometer paise={kit.dayRatePaise} className="items-baseline" /></p>
            <p className="mono mt-2">Per day · all items</p>
          </div>
          <div className="py-6 md:pl-8">
            <p className="mono">Deposit</p>
            <p className="display fig mt-3 text-[clamp(40px,5.4vw,80px)]"><Odometer paise={kit.depositPaise} className="items-baseline" /></p>
            <p className="mono mt-2">Held, then released after the check</p>
          </div>
        </div>
        <p className="mono mt-6">Demo data · from the seeded catalogue</p>
      </div>
    </section>
  );
}
