"use client";
import { motion } from "motion/react";
import { formatInr } from "@/lib/domain/money";
import { spring } from "@/components/motion/presets";
import { cn } from "@/lib/utils";

function Digit({ d }: { d: number }) {
  return (
    <span className="relative inline-block h-[1lh] w-[1ch] overflow-hidden align-bottom" aria-hidden>
      <motion.span className="absolute inset-x-0 top-0 flex flex-col" initial={false} animate={{ y: `${-d * 10}%` }} transition={spring}>
        {Array.from({ length: 10 }, (_, i) => <span key={i} className="block h-[1lh] text-center">{i}</span>)}
      </motion.span>
    </span>
  );
}

/** Money that rolls digit by digit. Tabular figures so nothing jitters. */
export function Odometer({ paise, className }: { paise: number; className?: string }) {
  const text = formatInr(paise);
  return (
    <span className={cn("tnum inline-flex items-end leading-tight", className)} aria-label={text} role="text">
      {[...text].map((ch, i) => (/\d/.test(ch) ? <Digit key={`${text.length - i}`} d={Number(ch)} /> : <span key={`${text.length - i}`} aria-hidden>{ch}</span>))}
    </span>
  );
}
