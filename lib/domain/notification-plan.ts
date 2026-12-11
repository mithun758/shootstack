import type { BookingEvent } from "./booking";
import type { NotificationType, Payload } from "./notifications";

export type Audience = "creator" | "house";
export interface PlanEntry { audience: Audience; type: NotificationType; payload: Payload; /** Do not tell the person who did it. */ excludeActor?: boolean }

export interface PlanBooking {
  id: string; code: string; briefId: string | null; renter: string; houseName: string; pickupLocation: string;
  pickupAt: Date | null; returnAt: Date | null; itemCount: number;
}

/**
 * Who hears about each status change, and what they are told. Every move in the booking life cycle
 * produces a notification except INSPECT and SETTLE, which are covered by the deposit and concern messages.
 */
export function planStatusNotifications(event: BookingEvent, b: PlanBooking, extra: { reason?: string; partial?: boolean; quotePaise?: number } = {}): PlanEntry[] {
  const mine = b.briefId ? `/shoots/${b.briefId}` : "/shoots";
  const common = { bookingId: b.id, code: b.code, houseName: b.houseName };
  const pickupAt = b.pickupAt?.toISOString() ?? null;
  const returnAt = b.returnAt?.toISOString() ?? null;
  switch (event) {
    case "SUBMIT":
      return [
        { audience: "house", type: "NEW_REQUEST", payload: { ...common, renter: b.renter, items: b.itemCount, pickupAt, href: "/inbox" } },
        { audience: "creator", type: "REQUEST_SENT", payload: { ...common, href: mine } },
      ];
    case "APPROVE":
      return [{ audience: "creator", type: "BOOKING_APPROVED", payload: { ...common, partial: !!extra.partial, quotePaise: extra.quotePaise ?? 0, href: mine } }];
    case "REJECT":
      return [{ audience: "creator", type: "BOOKING_REJECTED", payload: { ...common, reason: extra.reason ?? "", href: mine } }];
    case "FUND":
      return [
        { audience: "creator", type: "BOOKING_FUNDED", payload: { ...common, pickupAt, pickupLocation: b.pickupLocation, href: mine } },
        { audience: "house", type: "BOOKING_FUNDED", payload: { ...common, pickupAt, pickupLocation: b.pickupLocation, href: "/today" } },
      ];
    case "PICK_UP":
      return [
        { audience: "creator", type: "PICKED_UP", payload: { ...common, returnAt, href: mine } },
        { audience: "house", type: "PICKED_UP", payload: { ...common, returnAt, href: "/today" } },
      ];
    case "RETURN":
      return [
        { audience: "creator", type: "RETURNED", payload: { ...common, audience: "creator", href: mine } },
        { audience: "house", type: "RETURNED", payload: { ...common, audience: "house", href: "/concerns" } },
      ];
    case "CANCEL":
      return [
        { audience: "creator", type: "BOOKING_CANCELLED", payload: { ...common, href: mine }, excludeActor: true },
        { audience: "house", type: "BOOKING_CANCELLED", payload: { ...common, href: "/today" }, excludeActor: true },
      ];
    case "INSPECT":
    case "SETTLE":
      return [];
  }
}
