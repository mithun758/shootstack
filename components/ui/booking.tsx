"use client";
import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/components/motion/presets";
import { Dot } from "./mono";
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

/** Stays at the foot of every renter screen during an active rental: a ruled strip, a mono state with its dot, and the deposit still held. */
export function NowShootingBar({ title, status, dueLabel, depositPaise, href, note }: { title: string; status: "ontime" | "due" | "overdue"; dueLabel: string; depositPaise: number; href?: string; note?: string }) {
  const label = status === "overdue" ? "Overdue" : status === "due" ? "Due today" : "Out on shoot";
  const body = (
    <>
      <span className={cn("mono flex shrink-0 items-center gap-2", status === "ontime" ? "text-ink" : "text-accent")}><Dot kind={status === "ontime" ? "done" : "active"} />{label}</span>
      <span className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-medium">{title}</span><span className="mono block text-fg-muted">{dueLabel}{note ? ` · ${note}` : ""}</span></span>
      <span className="text-right"><Odometer paise={depositPaise} className="text-sm font-semibold" /><span className="mono block text-fg-muted">Deposit held</span></span>
    </>
  );
  const cls = "mx-auto flex w-full max-w-[1600px] items-center gap-4 px-5 py-3 md:px-8";
  return (
    <aside aria-label="Your rental right now" data-state={status} className="border-t border-ink bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-[14px]">
      {href ? <Link href={href} className={cn(cls, "min-h-14 transition-colors duration-[var(--t-fast)] hover:text-accent")}>{body}</Link> : <div className={cls}>{body}</div>}
    </aside>
  );
}
