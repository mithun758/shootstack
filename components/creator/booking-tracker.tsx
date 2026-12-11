"use client";
import { motion, useReducedMotion } from "motion/react";
import { Check, X } from "lucide-react";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill } from "@/components/ui/status-pill";
import { duration, spring } from "@/components/motion/presets";
import { IST } from "@/lib/domain/time";
import { nextHint, stepsReached, TRACKER_STEPS } from "@/lib/domain/tracker";
import { cn } from "@/lib/utils";

/** Where a booking stands, step by step, with when each step happened. Money and deposit stay in view beside it. */
export function BookingTracker({ status, houseName, returnAt, events, rentalPaise, deposit }: {
  status: string; houseName: string; returnAt: string | null; events: { step: number; at: string }[];
  rentalPaise: number; deposit: { heldPaise: number; status: string } | { expectedPaise: number } | null;
}) {
  const calm = useReducedMotion();
  const reachedAt = (i: number) => events.find((e) => e.step === i)?.at;
  const lastReached = events.length ? Math.max(...events.map((e) => e.step)) + 1 : 1;
  const reached = stepsReached(status, lastReached);
  const stopped = status === "REJECTED" || status === "CANCELLED";
  return (
    <section aria-labelledby="tracker-h" className="rounded-card border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tracker-h" className="font-heading text-lg font-semibold">Where things stand</h2>
        <p className="tnum flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
          <span>Rental <Odometer paise={rentalPaise} className="font-semibold text-ink" /></span>
          {deposit && <span className="flex items-center gap-2">Deposit <Odometer paise={"heldPaise" in deposit ? deposit.heldPaise : deposit.expectedPaise} className="font-semibold text-ink" /><StatusPill status={"heldPaise" in deposit ? deposit.status : "AWAITING_PAYMENT"} /></span>}
        </p>
      </div>
      <ol className="mt-5 grid gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-6" aria-label="Booking progress">
        {TRACKER_STEPS.map((label, i) => {
          const done = i < reached, current = !stopped && i === reached;
          const at = reachedAt(i);
          return (
            <li key={label} aria-current={current ? "step" : undefined} className="flex gap-3 sm:flex-col sm:gap-2">
              <span className="flex items-center gap-2">
                <motion.span layout={false} animate={current && !calm ? { scale: [1, 1.1, 1] } : { scale: 1 }} transition={current ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" } : spring}
                  className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold tnum", done ? "border-mint bg-mint text-iris-on" : current ? "border-iris text-iris-text" : "border-line-strong text-ink-2")}>
                  {done ? <Check size={16} strokeWidth={2.5} aria-hidden /> : i + 1}
                </motion.span>
                <span className="hidden h-px flex-1 bg-line-strong sm:block" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className={cn("block text-sm", done || current ? "font-medium text-ink" : "text-ink-2")}>{label}<span className="sr-only">{done ? ", done" : current ? ", next" : ", not yet"}</span></span>
                {at ? <span className="block text-xs text-ink-2">{IST.format(new Date(at)).replace(",", " ·")}</span> : current ? <span className="block text-xs text-ink-2">Next</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
      {stopped && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.base }} role="status" className="mt-4 flex items-center gap-2 text-sm text-coral"><X size={16} strokeWidth={1.5} aria-hidden />{status === "REJECTED" ? "This request was not approved." : "This booking was cancelled."}</motion.p>
      )}
      <p className="mt-4 text-sm text-ink-2" role="status">{nextHint(status, { houseName, returnAt: returnAt ? new Date(returnAt) : null })}</p>
    </section>
  );
}
