import type { Paise } from "./money";

const MIN = 60_000;
export const HOUR_MS = 60 * MIN;
export const DAY_MS = 24 * HOUR_MS;

/**
 * Late fee blocks. Nothing is charged until the grace period has passed. After that every started
 * 24 hour block, counted from the due time (not calendar days), is one block.
 */
export function lateBlocks(returnAt: Date, until: Date, graceMinutes: number): number {
  const late = until.getTime() - returnAt.getTime();
  if (late <= graceMinutes * MIN) return 0;
  return Math.ceil(late / DAY_MS);
}

/** What one block costs for an item: its day rate times the house's percentage. Whole paise, half up. */
export const blockFeePaise = (dayRatePaise: Paise, pct: number): Paise => Math.round((dayRatePaise * pct) / 100);

export function lateFeePaise(i: { dayRatePaise: Paise; pct: number; returnAt: Date; until: Date; graceMinutes: number }): Paise {
  return lateBlocks(i.returnAt, i.until, i.graceMinutes) * blockFeePaise(i.dayRatePaise, i.pct);
}

/** Running or final fee for a booking. An item that came back is charged up to its own return, the rest up to now. */
export function bookingLateFeePaise(lines: { dayRatePaise: Paise; returnedAt: Date | null }[], o: { returnAt: Date; now: Date; pct: number; graceMinutes: number }): Paise {
  return lines.reduce((sum, l) => sum + lateFeePaise({ dayRatePaise: l.dayRatePaise, pct: o.pct, returnAt: o.returnAt, until: l.returnedAt ?? o.now, graceMinutes: o.graceMinutes }), 0);
}

/** Overdue: past the due time with nothing scanned back in. */
export const isOverdue = (now: Date, returnAt: Date, returned: boolean): boolean => !returned && now.getTime() > returnAt.getTime();

/** Reminders go at the due time, two hours after, and a day after. */
export const REMINDER_OFFSETS_MS = [0, 2 * HOUR_MS, DAY_MS] as const;
export type ReminderStage = 0 | 1 | 2;
export const REMINDER_LABEL = ["due now", "2 hours overdue", "a day overdue"] as const;

/** Which reminder is owed right now, or null. Each stage is sent once, however often the check runs. */
export function dueReminderStage(now: Date, returnAt: Date, lastReminderAt: Date | null): ReminderStage | null {
  let stage: ReminderStage | null = null;
  REMINDER_OFFSETS_MS.forEach((off, i) => { if (now.getTime() >= returnAt.getTime() + off) stage = i as ReminderStage; });
  if (stage === null) return null;
  const stageAt = returnAt.getTime() + REMINDER_OFFSETS_MS[stage];
  return lastReminderAt && lastReminderAt.getTime() >= stageAt ? null : stage;
}

/** The house is warned when the next booking for this item starts within 48 hours. */
export const NEXT_BOOKING_WINDOW_MS = 48 * HOUR_MS;
export const nextBookingAtRisk = (nextStart: Date | null, now: Date): boolean => !!nextStart && nextStart.getTime() <= now.getTime() + NEXT_BOOKING_WINDOW_MS;
