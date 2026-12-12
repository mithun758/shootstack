import { render, type NotificationType, type Payload, type Rendered } from "@/lib/domain/notifications";
import { createHmac } from "node:crypto";

/**
 * The one map of "something happened": for each event, what the admin is told, what the renter is told, where each
 * notification opens, and which audiences have to look again. It adds visibility and notifications. It never changes
 * a booking's state: that is only ever done by transition() in lib/domain/booking.ts.
 */
export type Audience = "renter" | "admin";

export interface EventContext {
  bookingId?: string; code?: string; briefId?: string | null; renterId?: string; renterName?: string;
  houseId?: string; houseName?: string; itemName?: string; itemId?: string; text?: string; at?: string;
}

export const scope = {
  user: (id: string) => `user:${id}`,
  house: (id: string) => `house:${id}`,
  /** Every house admin: sign-ups and KYC are not tied to one house. */
  admins: "admins",
} as const;

/** Where each audience goes for an order. The admin side moves to /orders/[id] when the orders screen lands. */
export const hrefs = {
  renterOrder: (c: EventContext) => (c.briefId ? `/shoots/${c.briefId}` : "/shoots"),
  adminOrder: () => "/inbox",
  adminToday: () => "/today",
  adminReturns: () => "/concerns",
  adminRenters: () => "/renters",
  adminCalendar: () => "/calendar",
  renterDeposit: (c: EventContext) => hrefs.renterOrder(c),
} as const;

export type EventKey =
  | "renter.signed_up" | "kyc.approved" | "kyc.rejected" | "order.placed" | "order.approved" | "order.partly_approved" | "order.rejected"
  | "payment.received" | "order.funded" | "pickup.reminder" | "order.picked_up" | "issue.reported" | "order.overdue" | "order.returned"
  | "inspection.ok" | "concern.raised" | "concern.responded" | "order.settled" | "item.under_repair" | "passport.noted"
  | "pick.scanned" | "order.ready" | "substitution.proposed" | "substitution.approved" | "substitution.declined" | "substitution.accepted" | "job.problem" | "handover.scanned" | "return.scanned" | "pickup.slot_chosen";

export interface EventRow {
  /** The row of the brief's event map. */
  row: string;
  key: EventKey;
  by: "renter" | "admin" | "agency" | "system";
  admin: { type: NotificationType; href: (c: EventContext) => string } | null;
  renter: { type: NotificationType; href: (c: EventContext) => string } | null;
  /** Who has to look again, beyond the people notified: calendar bars, Today counts, the nav badge. */
  scopes: (c: EventContext) => string[];
}

const renterAndHouse = (c: EventContext) => [c.renterId && scope.user(c.renterId), c.houseId && scope.house(c.houseId)].filter(Boolean) as string[];

export const EVENT_MAP: EventRow[] = [
  { row: "1", key: "renter.signed_up", by: "renter", admin: { type: "KYC_SUBMITTED", href: hrefs.adminRenters }, renter: null, scopes: () => [scope.admins] },
  { row: "2a", key: "kyc.approved", by: "admin", admin: null, renter: { type: "KYC_ACTIVE", href: () => "/shoots" }, scopes: (c) => [scope.admins, ...(c.renterId ? [scope.user(c.renterId)] : [])] },
  { row: "2b", key: "kyc.rejected", by: "admin", admin: null, renter: { type: "KYC_REJECTED", href: () => "/shoots" }, scopes: (c) => [scope.admins, ...(c.renterId ? [scope.user(c.renterId)] : [])] },
  { row: "3", key: "order.placed", by: "renter", admin: { type: "NEW_REQUEST", href: hrefs.adminOrder }, renter: { type: "REQUEST_SENT", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "4a", key: "order.approved", by: "admin", admin: null, renter: { type: "BOOKING_APPROVED", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "4b", key: "order.partly_approved", by: "admin", admin: null, renter: { type: "ORDER_PARTLY_APPROVED", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "4c", key: "order.rejected", by: "admin", admin: null, renter: { type: "BOOKING_REJECTED", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "5-6", key: "payment.received", by: "agency", admin: { type: "PAYMENT_RECEIVED", href: hrefs.adminOrder }, renter: { type: "PAYMENT_RECEIVED", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "5-6", key: "order.funded", by: "system", admin: { type: "BOOKING_FUNDED", href: hrefs.adminToday }, renter: { type: "BOOKING_FUNDED", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "7", key: "pickup.reminder", by: "system", admin: { type: "PICKUP_REMINDER", href: hrefs.adminToday }, renter: { type: "PICKUP_REMINDER", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "8", key: "order.picked_up", by: "admin", admin: { type: "PICKED_UP", href: hrefs.adminToday }, renter: { type: "PICKED_UP", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "9", key: "issue.reported", by: "renter", admin: { type: "ISSUE_REPORTED", href: hrefs.adminReturns }, renter: { type: "ISSUE_RECORDED", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "10", key: "order.overdue", by: "system", admin: { type: "OVERDUE_ALERT", href: hrefs.adminReturns }, renter: { type: "OVERDUE_REMINDER", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "11", key: "order.returned", by: "admin", admin: { type: "RETURNED", href: hrefs.adminReturns }, renter: { type: "RETURNED", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "12a", key: "inspection.ok", by: "admin", admin: null, renter: { type: "DEPOSIT_RELEASED", href: hrefs.renterDeposit }, scopes: renterAndHouse },
  { row: "12b", key: "concern.raised", by: "admin", admin: null, renter: { type: "CONCERN_RAISED", href: hrefs.renterDeposit }, scopes: renterAndHouse },
  { row: "13", key: "concern.responded", by: "renter", admin: { type: "CONCERN_RESPONDED", href: hrefs.adminReturns }, renter: null, scopes: renterAndHouse },
  { row: "14", key: "order.settled", by: "admin", admin: null, renter: { type: "CONCERN_SETTLED", href: hrefs.renterDeposit }, scopes: renterAndHouse },
  { row: "15", key: "item.under_repair", by: "admin", admin: null, renter: { type: "ITEM_UNAVAILABLE", href: hrefs.renterOrder }, scopes: (c) => [...(c.houseId ? [scope.house(c.houseId)] : []), ...(c.renterId ? [scope.user(c.renterId)] : [])] },
  { row: "17a", key: "pick.scanned", by: "system", admin: null, renter: { type: "PACKING_PROGRESS", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "17b", key: "order.ready", by: "system", admin: null, renter: { type: "ORDER_READY", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "18a", key: "substitution.proposed", by: "system", admin: { type: "SUBSTITUTION_FOR_APPROVAL", href: () => "/warehouse-desk" }, renter: null, scopes: renterAndHouse },
  { row: "18b", key: "substitution.approved", by: "admin", admin: null, renter: { type: "SUBSTITUTION_OFFER", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "18c", key: "substitution.declined", by: "renter", admin: { type: "SUBSTITUTION_DECLINED", href: () => "/warehouse-desk" }, renter: null, scopes: renterAndHouse },
  { row: "18d", key: "substitution.accepted", by: "renter", admin: { type: "SUBSTITUTION_ACCEPTED", href: () => "/warehouse-desk" }, renter: null, scopes: renterAndHouse },
  { row: "19", key: "job.problem", by: "system", admin: { type: "JOB_PROBLEM", href: () => "/warehouse-desk" }, renter: null, scopes: renterAndHouse },
  { row: "20", key: "handover.scanned", by: "system", admin: null, renter: { type: "HANDOVER_PROGRESS", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "21", key: "return.scanned", by: "system", admin: null, renter: { type: "RETURN_PROGRESS", href: hrefs.renterOrder }, scopes: renterAndHouse },
  { row: "22", key: "pickup.slot_chosen", by: "renter", admin: { type: "PICKUP_SLOT_CHOSEN", href: hrefs.adminToday }, renter: null, scopes: renterAndHouse },
  { row: "16", key: "passport.noted", by: "admin", admin: null, renter: null, scopes: (c) => (c.houseId ? [scope.house(c.houseId)] : []) },
];

const byKey = new Map(EVENT_MAP.map((r) => [r.key, r]));
export const rowFor = (key: EventKey): EventRow => { const r = byKey.get(key); if (!r) throw new Error(`no event ${key}`); return r; };

export interface Notice { type: NotificationType; payload: Payload; rendered: Rendered }

/** The notification an audience gets for an event, or null when that audience is not told. The link is always the exact screen. */
export function noticeFor(key: EventKey, who: Audience, c: EventContext, extra: Payload = {}): Notice | null {
  const row = rowFor(key);
  const entry = who === "admin" ? row.admin : row.renter;
  if (!entry) return null;
  const payload: Payload = { bookingId: c.bookingId, code: c.code, houseName: c.houseName, renter: c.renterName, itemName: c.itemName, text: c.text, at: c.at, ...extra, href: entry.href(c) };
  return { type: entry.type, payload, rendered: render(entry.type, payload) };
}

export const scopesFor = (key: EventKey, c: EventContext): string[] => [...new Set(rowFor(key).scopes(c))];

/**
 * A scope's broadcast channel. It is an HMAC of the scope, so nobody can guess another person's channel, and a ping on it
 * carries nothing: no names, no ids, no figures. It only says "look again".
 */
export function channelFor(scopeKey: string, secret: string): string {
  return `live:${createHmac("sha256", secret).update(`live:${scopeKey}`).digest("hex").slice(0, 32)}`;
}
