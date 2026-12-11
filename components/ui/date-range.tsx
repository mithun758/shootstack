"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, eachDayOfInterval, endOfMonth, format, isBefore, startOfDay, startOfMonth, getDay } from "date-fns";
import { cn } from "@/lib/utils";

export interface Range { from?: Date; to?: Date }
const key = (d: Date) => format(d, "yyyy-MM-dd");

/** Unavailable days are hatched and disabled. A range cannot span one. */
export function DateRangePicker({ value, onChange, unavailable = new Set<string>(), today = new Date() }: { value: Range; onChange: (r: Range) => void; unavailable?: Set<string>; today?: Date }) {
  const [month, setMonth] = React.useState(startOfMonth(today));
  const days = eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) });
  const lead = (getDay(days[0]) + 6) % 7;
  const floor = startOfDay(today);

  function blocked(a: Date, b: Date) {
    return eachDayOfInterval({ start: a, end: b }).some((d) => unavailable.has(key(d)));
  }
  function pick(d: Date) {
    if (!value.from || value.to) return onChange({ from: d });
    if (key(d) === key(value.from)) return; // the return day has to be a later one, so ignore a second tap on the pickup day
    if (isBefore(d, value.from)) return onChange({ from: d });
    if (blocked(value.from, d)) return onChange({ from: d });
    onChange({ from: value.from, to: d });
  }
  return (
    <div className="w-full max-w-sm rounded-card border border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))} className="flex size-11 items-center justify-center rounded-control hover:bg-elevated"><ChevronLeft size={20} strokeWidth={1.5} /></button>
        <p className="font-heading font-semibold" aria-live="polite">{format(month, "MMMM yyyy")}</p>
        <button type="button" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))} className="flex size-11 items-center justify-center rounded-control hover:bg-elevated"><ChevronRight size={20} strokeWidth={1.5} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-ink-2">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="py-1">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1" role="group" aria-label="Choose pickup and return dates">
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {days.map((d) => {
          const off = isBefore(d, floor) || unavailable.has(key(d));
          const hatch = unavailable.has(key(d));
          const start = value.from && key(d) === key(value.from), end = value.to && key(d) === key(value.to);
          const inside = value.from && value.to && d > value.from && d < value.to;
          return (
            <button key={key(d)} type="button" disabled={off} onClick={() => pick(d)} aria-pressed={!!(start || end)}
              aria-label={`${format(d, "d MMMM")}${hatch ? ", unavailable" : ""}`}
              className={cn("relative flex h-11 items-center justify-center text-sm tnum transition-colors",
                off && "cursor-not-allowed text-ink-2", hatch && "hatched rounded-chip",
                !off && "hover:bg-elevated rounded-control", inside && "bg-iris-soft rounded-none",
                (start || end) && "rounded-control bg-iris font-semibold text-iris-on hover:bg-iris-hover")}>
              {format(d, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}
