import { formatInTimeZone } from "date-fns-tz";

export const TZ = "Asia/Kolkata";

export const IST = {
  parts(date: Date) {
    const [year, month, day] = formatInTimeZone(date, TZ, "yyyy-M-d").split("-").map(Number);
    return { year, month, day };
  },
  /** "11 Dec 2026, 6:00 pm" */
  format(date: Date): string {
    return formatInTimeZone(date, TZ, "d MMM yyyy, h:mm aaa");
  },
  dateKey(date: Date): string {
    return formatInTimeZone(date, TZ, "yyyy-MM-dd");
  },
  isSameDay(a: Date, b: Date): boolean {
    return IST.dateKey(a) === IST.dateKey(b);
  },
};

/** "In 4h · 6:00 pm", "3h ago · 6:00 pm" or "Just now · 6:00 pm". Under a minute either way counts as now, so small clock differences never read as "in 0m". */
export function relativeWithClock(target: Date, now: Date = new Date()): string {
  const diffMs = target.getTime() - now.getTime();
  const clock = formatInTimeZone(target, TZ, "h:mm aaa");
  if (Math.abs(diffMs) < 60_000) return `Just now · ${clock}`;
  const mins = Math.round(Math.abs(diffMs) / 60000);
  const span = mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.floor(mins / 60)}h` : `${Math.floor(mins / 1440)}d`;
  return diffMs > 0 ? `In ${span} · ${clock}` : `${span} ago · ${clock}`;
}

import { fromZonedTime } from "date-fns-tz";

const DAY_MS = 86_400_000;

/** Midnight IST at the start of the given yyyy-MM-dd, as a UTC instant. India has no DST, so days are always 24 h. */
export function istDayStart(dateKey: string): Date {
  return fromZonedTime(`${dateKey}T00:00:00`, TZ);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export const isDateKey = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(istDayStart(s).getTime());
