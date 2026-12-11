"use client";
import * as React from "react";
import { addMonths, eachDayOfInterval, endOfMonth, format, isBefore, startOfDay, startOfMonth, getDay } from "date-fns";
import { cn } from "@/lib/utils";

export interface Range { from?: Date; to?: Date }
const key = (d: Date) => format(d, "yyyy-MM-dd");

/**
 * A hairline calendar. Days that are taken are struck through and cannot be chosen, and a range cannot span one.
 * The chosen range is one continuous accent rule drawn under its dates, so the length of the shoot reads at a glance.
 */
export function DateRangePicker({ value, onChange, unavailable = new Set<string>(), today = new Date() }: { value: Range; onChange: (r: Range) => void; unavailable?: Set<string>; today?: Date }) {
  const [month, setMonth] = React.useState(startOfMonth(today));
  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const lead = (getDay(days[0]) + 6) % 7;
  const floor = startOfDay(today);

  function blocked(a: Date, b: Date) { return eachDayOfInterval({ start: a, end: b }).some((d) => unavailable.has(key(d))); }
  function pick(d: Date) {
    if (!value.from || value.to) return onChange({ from: d });
    if (key(d) === key(value.from)) return; // the return day has to be a later one, so ignore a second tap on the pickup day
    if (isBefore(d, value.from)) return onChange({ from: d });
    if (blocked(value.from, d)) return onChange({ from: d });
    onChange({ from: value.from, to: d });
  }
  const arrow = "mono flex size-11 items-center justify-center text-ink transition-colors duration-[var(--t-fast)] hover:text-accent";
  return (
    <div className="w-full max-w-[460px]">
      <div className="flex items-center justify-between border-y border-line">
        <button type="button" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))} className={arrow}>←</button>
        <p className="mono text-ink" aria-live="polite">{format(month, "MMMM yyyy")}</p>
        <button type="button" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))} className={arrow}>→</button>
      </div>
      <div className="mono grid grid-cols-7 text-center text-fg-muted" aria-hidden>{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="py-2">{d}</span>)}</div>
      <div className="grid grid-cols-7" role="group" aria-label="Choose pickup and return dates">
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {days.map((d) => {
          const taken = unavailable.has(key(d));
          const off = isBefore(d, floor) || taken;
          const start = !!value.from && key(d) === key(value.from), end = !!value.to && key(d) === key(value.to);
          const within = !!value.from && !!value.to && d >= value.from && d <= value.to;
          return (
            <button key={key(d)} type="button" disabled={off} onClick={() => pick(d)} aria-pressed={start || end}
              aria-label={`${format(d, "d MMMM")}${taken ? ", unavailable" : ""}`}
              className={cn("tnum relative flex h-12 items-center justify-center border-b-2 font-mono text-[13px] transition-colors duration-[var(--t-fast)]",
                within ? "border-accent" : "border-transparent",
                off ? "cursor-not-allowed text-fg-muted" : "text-ink hover:text-accent",
                taken && "line-through decoration-[1.5px]", (start || end) && "font-bold")}>
              {format(d, "d")}
              {(start || end) && <span aria-hidden className="absolute bottom-[3px] size-1.5 rounded-pill bg-accent" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
