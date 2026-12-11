"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { FileText } from "lucide-react";
import { duration, ease, stagger } from "@/components/motion/presets";
import { useShouldPlay } from "./use-once";

const SCAN_MS = 900;

export type RevealPhase = "scan" | "deal" | "done";

/**
 * Kit Reveal. A glow and a scan line pass over the brief, then the kit cards are dealt in 60 ms apart,
 * and the total rolls up from ₹0. `phase` tells the page what to show; `delay(i)` is a card's entrance delay.
 */
export function useKitReveal(bookingId: string, count: number, o: { force?: number } = {}) {
  const reduced = useReducedMotion() ?? false;
  const play = useShouldPlay(`ss-kit-revealed-${bookingId}`, { force: o.force, reduced });
  const [phase, setPhase] = React.useState<RevealPhase>("done");
  React.useEffect(() => {
    if (!play) { setPhase("done"); return; }
    setPhase("scan");
    const toDeal = setTimeout(() => setPhase("deal"), SCAN_MS);
    const toDone = setTimeout(() => setPhase("done"), SCAN_MS + stagger.deal(count) * 1000 + 700);
    return () => { clearTimeout(toDeal); clearTimeout(toDone); };
  }, [play, count, o.force]);
  return { phase, playing: !!play && phase !== "done", delay: (i: number) => stagger.deal(i) };
}

/** The brief with a scan line crossing it, glowing while it is read. */
export function BriefScan({ label, notes, active }: { label: string; notes: string | null; active: boolean }) {
  return (
    <motion.div
      className="relative overflow-hidden rounded-card border bg-sunken p-4"
      initial={false} animate={{ borderColor: active ? "var(--primary)" : "var(--border-subtle)", boxShadow: active ? "0 0 0 4px var(--primary-soft)" : "0 0 0 0 transparent" }} transition={{ duration: duration.base }}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-iris-soft text-iris-text"><FileText size={20} strokeWidth={1.5} aria-hidden /></span>
        <div className="min-w-0"><p className="text-sm font-medium">{label}</p><p className="text-sm text-ink-2">{notes || "Your brief is with our team."}</p></div>
      </div>
      {active && <motion.span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-iris shadow-[0_0_12px_2px_var(--primary)]" initial={{ y: 0, opacity: 1 }} animate={{ y: 92, opacity: [1, 1, 0] }} transition={{ duration: SCAN_MS / 1000, ease: ease.standard }} />}
    </motion.div>
  );
}
