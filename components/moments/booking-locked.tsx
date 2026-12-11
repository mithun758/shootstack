"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { Lock, LockOpen } from "lucide-react";
import { duration, ease, spring } from "@/components/motion/presets";
import { IST, addDays, istDayStart } from "@/lib/domain/time";
import { useShouldPlay } from "./use-once";

/**
 * Booking Locked. The dashed border turns solid, the lock springs shut, and the booked days fill Iris across a calendar band.
 * The two borders cross-fade (opacity only), the lock drops and settles, the band fills one day at a time.
 */
export function BookingLocked({ bookingId, code, pickupAt, returnAt, force }: { bookingId: string; code: string; pickupAt: string; returnAt: string; force?: number }) {
  const reduced = useReducedMotion() ?? false;
  const play = useShouldPlay(`ss-locked-seen-${bookingId}`, { force, reduced });
  const [locked, setLocked] = React.useState(true);
  React.useEffect(() => { if (play) { setLocked(false); const t = setTimeout(() => setLocked(true), 520); return () => clearTimeout(t); } setLocked(true); }, [play, force]);

  const start = istDayStart(IST.dateKey(new Date(pickupAt)));
  const days = Math.min(14, Math.max(1, Math.round((istDayStart(IST.dateKey(new Date(returnAt))).getTime() - start.getTime()) / 86_400_000) + 1));
  const cells = Array.from({ length: days }, (_, i) => addDays(start, i));
  const animate = !!play;

  return (
    <section aria-label="Booking locked" role="status" className="relative overflow-hidden rounded-card bg-surface p-5">
      {/* Dashed while it is only a request, solid once it is locked: two layers, cross-faded. */}
      <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-card border-2 border-dashed border-line-strong" initial={false} animate={{ opacity: locked ? 0 : 1 }} transition={{ duration: duration.slow, ease: ease.standard }} />
      <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-card border-2 border-mint" initial={false} animate={{ opacity: locked ? 1 : 0 }} transition={{ duration: duration.slow, ease: ease.standard }} />
      <div className="relative flex items-center gap-4">
        <motion.span initial={false} animate={animate && !locked ? { y: -10, rotate: -14, scale: 1.08 } : { y: 0, rotate: 0, scale: 1 }} transition={spring}
          className="flex size-14 shrink-0 items-center justify-center rounded-full text-mint" style={{ background: "color-mix(in srgb, var(--mint) 14%, transparent)" }}>
          {locked ? <Lock size={28} strokeWidth={1.5} aria-hidden /> : <LockOpen size={28} strokeWidth={1.5} aria-hidden />}
        </motion.span>
        <div><h2 className="font-heading text-lg font-semibold">Locked in</h2><p className="text-sm text-ink-2"><span className="font-mono">{code}</span> is paid and your dates are held for you.</p></div>
      </div>
      <ol className="relative mt-5 flex gap-1" aria-label={`Booked days, ${days}`}>
        {cells.map((d, i) => (
          <li key={i} className="relative h-9 min-w-0 flex-1 overflow-hidden rounded-chip bg-sunken">
            <motion.span aria-hidden className="absolute inset-0 origin-left rounded-chip bg-iris" initial={animate ? { scaleX: 0 } : { scaleX: 1 }} animate={{ scaleX: 1 }} transition={{ duration: duration.base, ease: ease.standard, delay: animate ? 0.55 + i * 0.05 : 0 }} />
            <span className="tnum relative flex size-full items-center justify-center text-xs font-medium text-iris-on">{IST.dateKey(d).slice(8)}</span>
          </li>
        ))}
      </ol>
      <p className="relative mt-2 text-xs text-ink-2">{IST.format(new Date(pickupAt))} to {IST.format(new Date(returnAt))}</p>
    </section>
  );
}
