"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/components/motion/presets";

export type ScanState = "idle" | "match" | "mismatch";

/** Corners animate in, snap tight on a match (Mint flash, 30 ms buzz) or shake in Coral with a reason. */
const SNAP_PX = 34;

export function ScanViewfinder({ state, reason, children }: { state: ScanState; reason?: string; children?: React.ReactNode }) {
  const calm = useReducedMotion() ?? false;
  const snap = state === "match";
  React.useEffect(() => {
    if (state === "match" && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(30);
  }, [state]);
  const tone = state === "match" ? "var(--mint)" : state === "mismatch" ? "var(--coral)" : "var(--text-primary)";
  const corner = "absolute size-10";
  const pad = state === "match" ? 28 : 12;
  return (
    <div className="space-y-3">
      <motion.div className="relative aspect-square w-full overflow-hidden rounded-card bg-sunken" animate={state === "mismatch" ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }} transition={{ duration: duration.slow }}>
        {children}
        <motion.div aria-hidden className="absolute inset-0 bg-mint" initial={{ opacity: 0 }} animate={{ opacity: state === "match" ? 0.1 : 0 }} transition={{ duration: calm ? duration.reduced : duration.quick }} />
        {/* Corners fly in, then snap tight around the code on a match. [corner classes, direction towards the centre] */}
        {([["left-0 top-0 rounded-tl-card border-l-4 border-t-4", 1, 1], ["right-0 top-0 rounded-tr-card border-r-4 border-t-4", -1, 1], ["bottom-0 left-0 rounded-bl-card border-b-4 border-l-4", 1, -1], ["bottom-0 right-0 rounded-br-card border-b-4 border-r-4", -1, -1]] as const).map(([cls, dx, dy], n) => (
          <motion.span key={n} aria-hidden className={cn(corner, cls)} style={{ borderColor: tone }}
            initial={{ opacity: 0, scale: 1.25 }}
            animate={{ opacity: 1, scale: 1, x: snap && !calm ? dx * SNAP_PX : 0, y: snap && !calm ? dy * SNAP_PX : 0 }}
            transition={calm ? { duration: duration.reduced } : { ...spring, delay: snap ? 0 : (n + 1) * 0.04 }} />
        ))}
        <motion.span aria-hidden className="absolute inset-x-6 h-0.5 bg-iris/70" animate={{ y: state === "idle" && !calm ? [pad * 4, 280, pad * 4] : 0, opacity: state === "idle" && !calm ? 1 : 0 }} transition={{ duration: calm ? duration.reduced : 2, ease: ease.standard, repeat: state === "idle" && !calm ? Infinity : 0 }} />
      </motion.div>
      <p role="status" aria-live="polite" className={cn("min-h-6 text-center text-base font-medium", state === "mismatch" ? "text-coral" : state === "match" ? "text-mint" : "text-ink-2")}>
        {state === "idle" ? "Point at the QR label" : state === "match" ? "Matched" : reason ?? "That does not match this booking"}
      </p>
    </div>
  );
}

const OUTLINES: Record<string, React.ReactNode> = {
  front: <><rect x="14" y="26" width="72" height="48" rx="6" /><circle cx="50" cy="50" r="14" /></>,
  back: <><rect x="14" y="26" width="72" height="48" rx="6" /><rect x="58" y="34" width="22" height="14" rx="2" /></>,
  mount: <><circle cx="50" cy="50" r="26" /><circle cx="50" cy="50" r="14" /></>,
  screen: <><rect x="18" y="28" width="64" height="44" rx="4" /><path d="M26 40h48M26 50h30" /></>,
};

/** Guide overlay so every photo of an item is framed the same way. */
export function PhotoGuideOverlay({ shot, label }: { shot: keyof typeof OUTLINES | string; label?: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      <svg viewBox="0 0 100 100" className="size-3/4 fill-none stroke-ink opacity-70" strokeWidth="1" strokeDasharray="3 3">{OUTLINES[shot] ?? OUTLINES.front}</svg>
      <span className="absolute bottom-3 rounded-chip bg-canvas/80 px-2 py-1 text-xs capitalize">{label ?? `${shot} view`}</span>
    </div>
  );
}
