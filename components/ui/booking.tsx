"use client";
import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useSpring } from "@/components/motion/use-spring";
import { Check, Clapperboard } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/components/motion/presets";
import { Odometer } from "./odometer";

export function BookingStepper({ steps, current, orientation = "horizontal" }: { steps: string[]; current: number; orientation?: "horizontal" | "vertical" }) {
  const calm = useReducedMotion();
  return (
    <ol className={cn("flex gap-2", orientation === "vertical" ? "flex-col" : "items-center")} aria-label="Progress">
      {steps.map((s, i) => {
        const done = i < current, active = i === current;
        return (
          <li key={s} className={cn("flex items-center gap-2", orientation === "horizontal" && i < steps.length - 1 && "flex-1")} aria-current={active ? "step" : undefined}>
            <motion.span layout initial={false} animate={{ scale: active ? 1.08 : 1 }} transition={spring}
              className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tnum",
                done ? "border-mint text-mint" : active ? "border-iris bg-iris text-iris-on" : "border-line-strong text-ink-2")}>
              {done ? <Check size={14} strokeWidth={2} aria-hidden /> : i + 1}
            </motion.span>
            <span className={cn("text-sm", active ? "font-medium text-ink" : "text-ink-2")}>{s}<span className="sr-only">{done ? ", complete" : active ? ", current" : ""}</span></span>
            {orientation === "horizontal" && i < steps.length - 1 && (
              <span className="relative mx-2 hidden h-px flex-1 bg-line-strong sm:block" aria-hidden>
                <motion.span className="absolute inset-0 origin-left bg-mint" initial={false} animate={{ scaleX: done ? 1 : 0 }} transition={{ duration: calm ? duration.reduced : duration.slow, ease: ease.standard }} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** held / deducted split ring. Mint = returned or held safely, Coral = deducted. */
export function DepositRing({ heldPaise, deductedPaise = 0, totalPaise, size = 132, tone = "mint", caption = "held" }: { heldPaise: number; deductedPaise?: number; totalPaise: number; size?: number; tone?: "mint" | "amber"; caption?: string }) {
  const calm = useReducedMotion();
  const r = 44, c = 2 * Math.PI * r;
  const keep = totalPaise ? (totalPaise - deductedPaise) / totalPaise : 0;
  const cut = totalPaise ? deductedPaise / totalPaise : 0;
  return (
    <figure className="inline-flex flex-col items-center gap-2" aria-label={`Deposit held ${heldPaise / 100} rupees of ${totalPaise / 100}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--border-subtle)" strokeWidth="8" />
          <motion.circle cx="50" cy="50" r={r} fill="none" stroke={`var(--${tone})`} strokeWidth="8" strokeLinecap="round"
            strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - keep) }}
            transition={{ duration: calm ? duration.reduced : duration.ring, ease: ease.standard }} />
          {cut > 0 && (
            <motion.circle cx="50" cy="50" r={r} fill="none" stroke="var(--coral)" strokeWidth="8" strokeLinecap="butt"
              strokeDasharray={`${c * cut} ${c}`} strokeDashoffset={-c * keep} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: calm ? 0 : duration.ring, duration: calm ? duration.reduced : duration.base }} />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <Odometer paise={heldPaise} className={size < 110 ? "text-[13px] font-semibold" : "text-base font-semibold"} />
          <span className="text-xs text-ink-2">{caption}</span>
        </div>
      </div>
    </figure>
  );
}

/** Stays at the bottom of every creator screen during an active rental. Sky, then Amber on the due day, then Coral once overdue. */
export function NowShootingBar({ title, status, dueLabel, depositPaise, href, note }: { title: string; status: "ontime" | "due" | "overdue"; dueLabel: string; depositPaise: number; href?: string; note?: string }) {
  const tone = status === "overdue" ? "coral" : status === "due" ? "amber" : "sky";
  const label = status === "overdue" ? "Overdue" : status === "due" ? "Due today" : "Out on shoot";
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-control" style={{ color: `var(--${tone})`, background: `color-mix(in srgb, var(--${tone}) 14%, transparent)` }}>
        <Clapperboard size={20} strokeWidth={1.5} aria-hidden />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block text-xs" style={{ color: `var(--${tone})` }}>{label} · {dueLabel}{note ? ` · ${note}` : ""}</span>
      </span>
      <span className="text-right"><Odometer paise={depositPaise} className="text-sm font-semibold" /><span className="block text-xs text-ink-2">deposit held</span></span>
    </>
  );
  const calmSpring = useSpring();
  const cls = "mx-auto flex w-full max-w-[960px] items-center gap-3 rounded-card border border-line bg-elevated px-4 py-3 shadow-elevated";
  return (
    <motion.aside initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={calmSpring} aria-label="Your rental right now" data-state={status}>
      {href ? <Link href={href} className={cn(cls, "min-h-14 transition-colors hover:border-line-strong")}>{body}</Link> : <div className={cls}>{body}</div>}
    </motion.aside>
  );
}
