import { addDays, IST, istDayStart } from "./time";
import type { Paise } from "./money";

const DAY_MS = 86_400_000;
const HANDOVER_HOUR_IST = 10;

/** Started 24 hour blocks, at least one. */
export function rentalDays(pickupAt: Date, returnAt: Date): number {
  return Math.max(1, Math.ceil((returnAt.getTime() - pickupAt.getTime()) / DAY_MS));
}

export function lineRentalPaise(dayRatePaise: Paise, days: number): Paise {
  return dayRatePaise * days;
}

export interface KitLine { dayRatePaise: Paise; depositPaise: Paise }

export interface KitSummary {
  /** null until dates are chosen */
  rentalPaise: Paise | null;
  depositPaise: Paise;
  /** rental plus deposit, null until dates are chosen */
  totalPaise: Paise | null;
}

export function kitSummary(lines: KitLine[], days: number | null): KitSummary {
  const depositPaise = lines.reduce((s, l) => s + l.depositPaise, 0);
  if (days === null) return { rentalPaise: null, depositPaise, totalPaise: null };
  const rentalPaise = lines.reduce((s, l) => s + lineRentalPaise(l.dayRatePaise, days), 0);
  return { rentalPaise, depositPaise, totalPaise: rentalPaise + depositPaise };
}

export type WindowResult =
  | { ok: true; pickupAt: Date; returnAt: Date; days: number }
  | { ok: false; message: string };

/**
 * Creators choose dates, not times. Pickup and return are both at 10:00 IST,
 * so a pickup on the 12th and a return on the 14th is two days.
 */
export function bookingWindow(pickupKey: string, returnKey: string, now: Date = new Date()): WindowResult {
  const valid = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(istDayStart(k).getTime());
  if (!valid(pickupKey) || !valid(returnKey)) return { ok: false, message: "Choose a pickup and a return date." };
  if (returnKey <= pickupKey) return { ok: false, message: "The return date needs to be after the pickup date." };
  if (pickupKey < IST.dateKey(now)) return { ok: false, message: "The pickup date cannot be in the past." };
  const at = (k: string) => new Date(istDayStart(k).getTime() + HANDOVER_HOUR_IST * 3_600_000);
  const pickupAt = at(pickupKey), returnAt = at(returnKey);
  return { ok: true, pickupAt, returnAt, days: rentalDays(pickupAt, returnAt) };
}

export { addDays };
