"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { Camera, RotateCw } from "lucide-react";
import { duration, ease, hoverLift, press } from "@/components/motion/presets";
import { formatInr } from "@/lib/domain/money";
import { StatusPill } from "./status-pill";

export const BLUR = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0IiBoZWlnaHQ9IjMiPjxyZWN0IHdpZHRoPSI0IiBoZWlnaHQ9IjMiIGZpbGw9IiMxYzFmMjYiLz48L3N2Zz4=";

export function GearCard({ id, name, category, dayRatePaise, depositPaise, status, tint = "var(--sky)", imageUrl, onClick }: {
  id: string; name: string; category: string; dayRatePaise: number; depositPaise: number; status: string; tint?: string; imageUrl?: string | null; onClick?: () => void;
}) {
  return (
    <motion.button type="button" onClick={onClick} whileHover={hoverLift} whileTap={press}
      style={{ viewTransitionName: `gear-${id}`, background: `color-mix(in srgb, ${tint} 6%, var(--bg-surface))` }}
      className="group flex w-full flex-col overflow-hidden rounded-card border border-line text-left shadow-elevated transition-colors hover:border-line-strong">
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-sunken text-ink-2">{imageUrl ? <Image src={imageUrl} alt="" fill sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw" placeholder="blur" blurDataURL={BLUR} className="object-cover" /> : <Camera size={32} strokeWidth={1.5} aria-hidden />}
        <div className="absolute left-3 top-3"><StatusPill status={status} /></div>
      </div>
      <div className="space-y-2 p-4">
        <div><p className="text-xs text-ink-2">{category}</p><p className="font-heading text-base font-semibold leading-snug">{name}</p></div>
        <div className="flex items-end justify-between tnum">
          <span><span className="text-base font-semibold">{formatInr(dayRatePaise)}</span><span className="text-xs text-ink-2"> / day</span></span>
          <span className="text-xs text-ink-2">Deposit {formatInr(depositPaise)}</span>
        </div>
      </div>
    </motion.button>
  );
}

export interface PassportRow { id: string; date: string; kind: string; condition: "OK" | "DAMAGED"; who: string; thumb?: string | null }

/** Wallet-style card that flips to the item's handover timeline. */
export function PassportCard({ name, serial, entries, onPair }: { name: string; serial: string; entries: PassportRow[]; onPair?: (id: string) => void }) {
  const [flipped, setFlipped] = React.useState(false);
  const calm = useReducedMotion() ?? false;
  // With reduced motion the two faces cross-fade instead of turning over.
  const face = (back: boolean) => (calm ? { opacity: flipped === back ? 1 : 0, visibility: (flipped === back ? "visible" : "hidden") as "visible" | "hidden", transition: { duration: duration.reduced } } : undefined);
  return (
    <div className="[perspective:1200px]">
      <motion.div className="relative min-h-[260px] [transform-style:preserve-3d]" animate={{ rotateY: calm ? 0 : flipped ? 180 : 0 }} transition={{ duration: duration.slow, ease: ease.standard }}>
        <motion.div animate={face(false)} initial={false} className="absolute inset-0 flex flex-col justify-between rounded-modal border border-line bg-surface p-5 shadow-elevated [backface-visibility:hidden]" aria-hidden={flipped}>
          <div><p className="text-xs uppercase tracking-wide text-ink-2">Gear Passport</p><p className="mt-2 font-heading text-xl font-semibold">{name}</p></div>
          <div className="flex items-end justify-between">
            <span className="font-mono text-sm text-ink-2">{serial}</span>
            <button type="button" tabIndex={flipped ? -1 : 0} onClick={() => setFlipped(true)} className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-iris-text hover:bg-iris-soft"><RotateCw size={16} strokeWidth={1.5} aria-hidden />View history</button>
          </div>
        </motion.div>
        <motion.div animate={face(true)} initial={false} className={"absolute inset-0 flex flex-col rounded-modal border border-line bg-surface p-5 shadow-elevated [backface-visibility:hidden]" + (calm ? "" : " [transform:rotateY(180deg)]")} aria-hidden={!flipped}>
          <div className="flex items-center justify-between"><p className="font-heading text-base font-semibold">Handovers</p>
            <button type="button" tabIndex={flipped ? 0 : -1} onClick={() => setFlipped(false)} className="min-h-11 rounded-control px-3 text-sm text-ink-2 hover:text-ink">Back</button></div>
          <ol className="mt-2 flex-1 space-y-1 overflow-y-auto">
            {entries.length === 0 && <li className="py-6 text-center text-ink-2">No handovers yet</li>}
            {entries.map((e) => (
              <li key={e.id}><button type="button" tabIndex={flipped ? 0 : -1} onClick={() => onPair?.(e.id)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-2 py-1 text-left hover:bg-elevated">
                {e.thumb !== undefined && <span className="relative size-10 shrink-0 overflow-hidden rounded-control border border-line bg-sunken">{e.thumb ? <Image src={e.thumb} alt="" fill sizes="40px" placeholder="blur" blurDataURL={BLUR} className="object-cover" /> : null}</span>}
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{e.kind}</span><span className="block truncate text-xs text-ink-2">{e.date} · {e.who}</span></span>
                <StatusPill status={e.condition} /></button></li>
            ))}
          </ol>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** Before and after. Drag, or use the arrow keys on the handle. */
export function ComparisonSlider({ before, after }: { before: React.ReactNode; after: React.ReactNode }) {
  const [pos, setPos] = React.useState(50);
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-card border border-line bg-sunken select-none">
      <div className="absolute inset-0">{after}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>{before}</div>
      <span className="absolute left-3 top-3 rounded-chip bg-canvas/80 px-2 py-1 text-xs">Before</span>
      <span className="absolute right-3 top-3 rounded-chip bg-canvas/80 px-2 py-1 text-xs">After</span>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${pos}%` }}><span className="absolute left-1/2 top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-canvas" /></div>
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Compare before and after" className="absolute inset-0 size-full cursor-ew-resize opacity-0" />
    </div>
  );
}
