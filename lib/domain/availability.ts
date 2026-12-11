/**
 * Availability engine (pure, no I/O).
 * A reservation covers [pickupAt, returnAt + bufferHours): the buffer sits AFTER the return only.
 * Ranges are half-open, so a booking may start exactly when the previous buffer ends.
 */
export type ItemStatus = "AVAILABLE" | "UNDER_REPAIR" | "RETIRED";

export interface Period { start: Date; end: Date }

export type Unavailable = "INVALID_RANGE" | "UNDER_REPAIR" | "RETIRED" | "OVERLAP";

export type AvailabilityResult =
  | { available: true }
  | { available: false; reason: Unavailable; conflict?: Period };

const HOUR_MS = 3_600_000;

export function reservationPeriod(pickupAt: Date, returnAt: Date, bufferHours: number): Period {
  return { start: pickupAt, end: new Date(returnAt.getTime() + bufferHours * HOUR_MS) };
}

export function periodsOverlap(a: Period, b: Period): boolean {
  return a.start < b.end && b.start < a.end;
}

export function isValidRange(pickupAt: Date, returnAt: Date): boolean {
  return !Number.isNaN(pickupAt.getTime()) && !Number.isNaN(returnAt.getTime()) && returnAt > pickupAt;
}

export function checkAvailability(input: {
  itemStatus: ItemStatus;
  pickupAt: Date;
  returnAt: Date;
  bufferHours: number;
  reservations: Period[];
}): AvailabilityResult {
  const { itemStatus, pickupAt, returnAt, bufferHours, reservations } = input;
  if (!isValidRange(pickupAt, returnAt)) return { available: false, reason: "INVALID_RANGE" };
  if (itemStatus === "UNDER_REPAIR") return { available: false, reason: "UNDER_REPAIR" };
  if (itemStatus === "RETIRED") return { available: false, reason: "RETIRED" };
  const wanted = reservationPeriod(pickupAt, returnAt, bufferHours);
  const conflict = reservations.find((r) => periodsOverlap(wanted, r));
  return conflict ? { available: false, reason: "OVERLAP", conflict } : { available: true };
}

/** Plain-language reason, never blames the user. */
export function unavailableMessage(reason: Unavailable): string {
  switch (reason) {
    case "INVALID_RANGE": return "The return date needs to be after the pickup date.";
    case "UNDER_REPAIR": return "This item is under repair for now.";
    case "RETIRED": return "This item is no longer offered.";
    case "OVERLAP": return "This item is already booked for those dates.";
  }
}
