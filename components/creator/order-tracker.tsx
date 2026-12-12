"use client";
import * as React from "react";
import { Figure } from "@/components/ui/figure";
import { Odometer } from "@/components/ui/odometer";
import { StatusLabel } from "@/components/ui/status-pill";
import { IST } from "@/lib/domain/time";
import { nextHint, stepsReached, TRACKER_STEPS } from "@/lib/domain/tracker";
import { cn } from "@/lib/utils";

/**
 * Seven nodes on one hairline. Done is a filled ink dot, the current step is an accent dot with its label in accent,
 * what is still to come is hollow. Each node carries the time it was reached.
 */
export function OrderTracker({ status, houseName, returnAt, events, rentalPaise, deposit, substep }: {
  /** A sub-step under Funded while the warehouse works: "PACKING · 2 / 5", then "READY". */
  substep?: string | null;
  status: string; houseName: string; returnAt: string | null; events: { step: number; at: string }[];
  rentalPaise: number; deposit: { heldPaise: number; status: string } | { expectedPaise: number } | null;
}) {
  const reachedAt = (i: number) => events.find((e) => e.step === i)?.at;
  const lastReached = events.length ? Math.max(...events.map((e) => e.step)) + 1 : 1;
  const reached = stepsReached(status, lastReached);
  const stopped = status === "REJECTED" || status === "CANCELLED";
  const n = TRACKER_STEPS.length;
  const progress = Math.min(1, Math.max(0, (reached - 1) / (n - 1)));
  return (
    <section aria-labelledby="tracker-h" className="border-t border-ink pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <h2 id="tracker-h" className="mono font-normal text-fg-muted">Where things stand</h2>
        <p className="mono tnum flex flex-wrap items-center gap-x-6 gap-y-1">
          <span className="flex items-center gap-2">Rental <Odometer paise={rentalPaise} className="text-[13px] font-medium" /></span>
          {deposit && <span className="flex items-center gap-2">Deposit <Odometer paise={"heldPaise" in deposit ? deposit.heldPaise : deposit.expectedPaise} className="text-[13px] font-medium" /><StatusLabel status={"heldPaise" in deposit ? deposit.status : "AWAITING_PAYMENT"} /></span>}
        </p>
      </div>

      <ol aria-label="Booking progress" className="relative mt-8 grid gap-y-5 md:grid-cols-7 md:gap-y-0">
        {/* the hairline, and the stretch of it already travelled */}
        <span aria-hidden className="absolute left-1 top-2 hidden h-px bg-[var(--rule-strong)] md:block" style={{ width: `${(100 * (n - 1)) / n}%` }} />
        <span aria-hidden className="absolute left-1 top-2 hidden h-px origin-left bg-ink transition-transform duration-[var(--t-reveal-short)] ease-[var(--ease)] md:block" style={{ width: `${(100 * (n - 1)) / n}%`, transform: `scaleX(${progress})` }} />
        {TRACKER_STEPS.map((label, i) => {
          const done = i < reached, current = !stopped && i === reached;
          const at = reachedAt(i);
          return (
            <li key={label} aria-current={current ? "step" : undefined} className="relative flex gap-4 md:block">
              <span aria-hidden className={cn("relative z-10 mt-1 block size-[9px] shrink-0 rounded-pill border bg-canvas", done ? "border-ink bg-ink" : current ? "border-accent bg-accent" : "border-fg-muted")} />
              <span className="block md:mt-4">
                <span className={cn("mono block", current ? "text-accent" : done ? "text-ink" : "text-fg-muted")}>{label}<span className="sr-only">{done ? ", done" : current ? ", next" : ", not yet"}</span></span>
                <span className="mono tnum block text-[10px] text-fg-muted">{at ? IST.format(new Date(at)).replace(",", " ·") : current ? "Next" : "—"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {substep && <p className="mono mt-5 text-accent" data-substep aria-live="polite">FUNDED · {substep}</p>}
      {stopped && <p role="status" className="mono mt-6 text-accent">{status === "REJECTED" ? "Not approved" : "Cancelled"} · this request stopped at step {reached || 1}</p>}
      <p className="mt-6 max-w-[62ch] text-[17px]" role="status">{nextHint(status, { houseName, returnAt: returnAt ? new Date(returnAt) : null })}</p>
    </section>
  );
}

/** A huge figure and what it is, used for the held deposit and similar. */
export function BigFigure({ paise, unit }: { paise: number; unit: string }) {
  return <Figure paise={paise} unit={unit} className="text-[clamp(56px,9vw,132px)]" />;
}
