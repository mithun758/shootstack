"use client";
import { formatInr } from "@/lib/domain/money";
import { cn } from "@/lib/utils";

function Digit({ d }: { d: number }) {
  return (
    <span className="fig-digit" aria-hidden>
      <span className="fig-col" style={{ transform: `translateY(${-d * 10}%)` }}>
        {Array.from({ length: 10 }, (_, i) => <span key={i}>{i}</span>)}
      </span>
    </span>
  );
}

/** Money that rolls digit by digit. Tabular figures so nothing jitters. Keyed from the right so a digit rolls instead of remounting. */
export function Odometer({ paise, className }: { paise: number; className?: string }) {
  const text = formatInr(paise);
  return (
    <span className={cn("fig inline-flex items-end", className)} aria-label={text} role="text">
      {[...text].map((ch, i) => (/\d/.test(ch) ? <Digit key={text.length - i} d={Number(ch)} /> : <span key={text.length - i} aria-hidden className="inline-block">{ch}</span>))}
    </span>
  );
}

/** A plain count that rolls digit by digit, with no currency. */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
  const text = String(value);
  return (
    <span className={cn("fig inline-flex items-end", className)} aria-label={text} role="text">
      {[...text].map((ch, i) => <Digit key={text.length - i} d={Number(ch)} />)}
    </span>
  );
}
