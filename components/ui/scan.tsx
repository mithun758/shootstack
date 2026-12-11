"use client";
import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/components/motion/presets";

export type ScanState = "idle" | "match" | "mismatch";

/** Corners animate in, snap tight on a match (Mint flash, 30 ms buzz) or shake in Coral with a reason. */
export function ScanViewfinder({ state, reason, children }: { state: ScanState; reason?: string; children?: React.ReactNode }) {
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
        <motion.div aria-hidden className="absolute inset-0 bg-mint" initial={{ opacity: 0 }} animate={{ opacity: state === "match" ? 0.1 : 0 }} transition={{ duration: duration.quick }} />
        {[["left-0 top-0 rounded-tl-card border-l-4 border-t-4", 1], ["right-0 top-0 rounded-tr-card border-r-4 border-t-4", 2], ["bottom-0 left-0 rounded-bl-card border-b-4 border-l-4", 3], ["bottom-0 right-0 rounded-br-card border-b-4 border-r-4", 4]].map(([cls, n]) => (
          <motion.span key={n as number} aria-hidden className={cn(corner, cls as string)} style={{ borderColor: tone, inset: undefined }}
            initial={{ opacity: 0, scale: 1.25 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: (n as number) * 0.04 }} />
        ))}
        <motion.span aria-hidden className="absolute inset-x-6 h-0.5 bg-iris/70" animate={{ y: state === "idle" ? [pad * 4, 280, pad * 4] : 0, opacity: state === "idle" ? 1 : 0 }} transition={{ duration: 2, ease: ease.standard, repeat: state === "idle" ? Infinity : 0 }} />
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
