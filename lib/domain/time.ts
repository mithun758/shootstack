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

/** "Due in 4h · 6:00 pm" style relative plus absolute time. */
export function relativeWithClock(target: Date, now: Date = new Date()): string {
  const mins = Math.round((target.getTime() - now.getTime()) / 60000);
  const abs = Math.abs(mins);
  const span = abs < 60 ? `${abs}m` : abs < 1440 ? `${Math.floor(abs / 60)}h` : `${Math.floor(abs / 1440)}d`;
  const clock = formatInTimeZone(target, TZ, "h:mm aaa");
  return mins >= 0 ? `In ${span} · ${clock}` : `${span} ago · ${clock}`;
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
