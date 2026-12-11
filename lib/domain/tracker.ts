import { IST } from "./time";

export const TRACKER_STEPS = ["Placed", "Approved", "Funded", "Picked up", "Returned", "Inspected", "Settled"] as const;

/** How many of the steps are complete for a booking status. A rejected or cancelled booking stops where it was. */
export function stepsReached(status: string, lastReached = 0): number {
  switch (status) {
    case "PENDING_APPROVAL": return 1;
    case "APPROVED": return 2;
    case "FUNDED": return 3;
    case "PICKED_UP": return 4;
    case "RETURNED_PENDING_INSPECTION": return 5;
    case "INSPECTED": return 6;
    case "SETTLED": return 7;
    case "REJECTED": case "CANCELLED": return lastReached;
    default: return 0;
  }
}

/** The audit actions that mark each step, in order. */
export const STEP_ACTION = ["booking.submit", "booking.approve", "booking.fund", "booking.pick_up", "booking.return", "booking.inspect", "booking.settle"] as const;

export const stepIndexOf = (action: string): number => STEP_ACTION.indexOf(action as (typeof STEP_ACTION)[number]);

/** What happens next, in plain words, for the person watching. */
export function nextHint(status: string, o: { houseName: string; returnAt?: Date | null }): string {
  switch (status) {
    case "PENDING_APPROVAL": return `Waiting for ${o.houseName} to approve.`;
    case "APPROVED": return "Payment is next. Rental and deposit both need to be paid.";
    case "FUNDED": return `Pick your gear up from ${o.houseName} on the day.`;
    case "PICKED_UP": return o.returnAt ? `Return it by ${IST.format(o.returnAt)}.` : "Return it on time.";
    case "RETURNED_PENDING_INSPECTION": case "INSPECTED": return `${o.houseName} is checking your gear.`;
    case "SETTLED": return "All done. Your deposit has been dealt with.";
    case "REJECTED": return "This request was not approved.";
    case "CANCELLED": return "This booking was cancelled.";
    default: return "";
  }
}

// ───────────────────────── The Now Shooting bar ─────────────────────────

export type RentalBarState = "ontime" | "due" | "overdue";

/** Sky while there is time, Amber on the day it is due, Coral once it is past due. Days are counted in India. */
export function rentalBarState(now: Date, returnAt: Date): RentalBarState {
  if (now.getTime() > returnAt.getTime()) return "overdue";
  return IST.isSameDay(now, returnAt) ? "due" : "ontime";
}
