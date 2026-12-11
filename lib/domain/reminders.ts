import { IST, istDayStart } from "./time";

const HOUR_MS = 3_600_000;
/** The reminder goes out from 9:00 am IST on the day before pickup. */
export const REMINDER_HOUR_IST = 9;

/** When the day-before reminder window opens for a pickup. */
export function pickupReminderOpensAt(pickupAt: Date): Date {
  const pickupDayStart = istDayStart(IST.dateKey(pickupAt));
  return new Date(pickupDayStart.getTime() - (24 - REMINDER_HOUR_IST) * HOUR_MS);
}

/**
 * A pickup reminder is owed once, from 9:00 am IST on the day before until the pickup itself.
 * A booking confirmed after that window opened is reminded straight away, and says "today" if the pickup is today.
 */
export function pickupReminderDue(now: Date, pickupAt: Date, alreadySent: boolean): { due: false } | { due: true; when: "today" | "tomorrow" } {
  if (alreadySent) return { due: false };
  if (now.getTime() >= pickupAt.getTime()) return { due: false };
  if (now.getTime() < pickupReminderOpensAt(pickupAt).getTime()) return { due: false };
  return { due: true, when: IST.isSameDay(now, pickupAt) ? "today" : "tomorrow" };
}
