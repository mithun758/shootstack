"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/overlays";
import { Odometer } from "@/components/ui/odometer";
import { duration, ease } from "@/components/motion/presets";
import { formatInr } from "@/lib/domain/money";
import { useShouldPlay } from "./use-once";

export interface Deduction { name: string; description: string; amountPaise: number }

const R = 44, C = 2 * Math.PI * R;

/**
 * Deposit Released. A Mint ring fills over 900 ms while the amount held rolls down to ₹0 and the amount returned rolls up.
 * With a deduction the ring splits into Mint and Coral, and the breakdown opens by itself.
 */
export function DepositReleased({ bookingId, heldPaise, deductedPaise, refundedPaise, deductions = [], force }: { bookingId: string; heldPaise: number; deductedPaise: number; refundedPaise: number; deductions?: Deduction[]; force?: number }) {
  const reduced = useReducedMotion() ?? false;
  const play = useShouldPlay(`ss-deposit-released-${bookingId}`, { force, reduced });
  const animate = !!play;
  const [phase, setPhase] = React.useState<"start" | "filled">("filled");
  const [showBreakdown, setShowBreakdown] = React.useState(false);
  const split = deductedPaise > 0;
  const keep = heldPaise ? refundedPaise / heldPaise : 0;
  const cut = heldPaise ? deductedPaise / heldPaise : 0;

  React.useEffect(() => {
    if (!animate) { setPhase("filled"); setShowBreakdown(false); return; }
    setPhase("start");
    const fill = setTimeout(() => setPhase("filled"), 80);
    const open = split ? setTimeout(() => setShowBreakdown(true), duration.ring * 1000 + 700) : undefined; // after the split, not during it
    return () => { clearTimeout(fill); if (open) clearTimeout(open); };
  }, [animate, split, force]);

  const filled = phase === "filled";
  return (
    <figure className="flex flex-wrap items-center gap-5" aria-label={split ? `Deposit settled: ${formatInr(refundedPaise)} returned, ${formatInr(deductedPaise)} deducted` : `Deposit released: ${formatInr(refundedPaise)} returned`}>
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--border-subtle)" strokeWidth="8" />
          <motion.circle cx="50" cy="50" r={R} fill="none" stroke="var(--mint)" strokeWidth="8" strokeLinecap={split ? "butt" : "round"} strokeDasharray={C}
            initial={false} animate={{ strokeDashoffset: filled ? C * (1 - keep) : C }} transition={{ duration: animate ? duration.ring : duration.reduced, ease: ease.standard }} />
          {split && <motion.circle cx="50" cy="50" r={R} fill="none" stroke="var(--coral)" strokeWidth="8" strokeDasharray={`${C * cut} ${C}`} strokeDashoffset={-C * keep}
            initial={false} animate={{ opacity: filled ? 1 : 0 }} transition={{ duration: duration.base, delay: animate ? duration.ring : 0 }} />}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <Odometer paise={filled ? 0 : heldPaise} className="text-lg font-semibold" />
          <span className="text-xs text-ink-2">held</span>
        </div>
      </div>
      <figcaption className="space-y-1">
        <p className="text-xs text-ink-2">Returned to you</p>
        <p className="font-heading text-3xl font-semibold text-mint"><Odometer paise={filled ? refundedPaise : 0} /></p>
        {split && <p className="tnum text-sm text-ink-2"><span className="text-coral">{formatInr(deductedPaise)}</span> kept for the agreed concern</p>}
        {split && deductions.length > 0 && <Button variant="ghost" className="-ml-3" onClick={() => setShowBreakdown(true)}>See the breakdown</Button>}
      </figcaption>
      {split && deductions.length > 0 && (
        <Modal open={showBreakdown} onOpenChange={setShowBreakdown} title="Where your deposit went" description={`${formatInr(heldPaise)} was held. ${formatInr(refundedPaise)} came back to you.`}>
          <ul className="divide-y divide-line">
            {deductions.map((d) => <li key={d.name} className="flex items-start justify-between gap-4 py-3"><span className="min-w-0"><span className="block font-medium">Concern raised on {d.name}</span><span className="block text-sm text-ink-2">{d.description}</span></span><span className="tnum shrink-0 font-semibold text-coral">{formatInr(d.amountPaise)}</span></li>)}
          </ul>
          <dl className="tnum mt-3 space-y-1 border-t border-line pt-3 text-sm"><div className="flex justify-between"><dt className="text-ink-2">Deposit held</dt><dd>{formatInr(heldPaise)}</dd></div><div className="flex justify-between"><dt className="text-ink-2">Kept</dt><dd className="text-coral">{formatInr(deductedPaise)}</dd></div><div className="flex justify-between font-semibold"><dt>Returned to you</dt><dd className="text-mint">{formatInr(refundedPaise)}</dd></div></dl>
          <div className="mt-4 flex justify-end"><Button variant="primary" onClick={() => setShowBreakdown(false)}>Got it</Button></div>
        </Modal>
      )}
    </figure>
  );
}
