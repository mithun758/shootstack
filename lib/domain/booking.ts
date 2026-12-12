/**
 * Booking state machine (pure). Every status change in the app goes through transition().
 *
 * DRAFT -> PENDING_APPROVAL -> APPROVED -> FUNDED -> PICKED_UP -> RETURNED_PENDING_INSPECTION -> INSPECTED -> SETTLED
 * Side exits: REJECTED (from PENDING_APPROVAL), CANCELLED (any time before PICKED_UP).
 * OVERDUE is a flag on PICKED_UP, not a state.
 */
export type BookingStatus =
  | "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "FUNDED" | "PICKED_UP"
  | "RETURNED_PENDING_INSPECTION" | "INSPECTED" | "SETTLED" | "REJECTED" | "CANCELLED";

export type BookingEvent =
  | "SUBMIT" | "APPROVE" | "REJECT" | "FUND" | "PICK_UP" | "RETURN" | "INSPECT" | "SETTLE" | "CANCEL";

export type ActorRole = "CREATOR" | "HOUSE_ADMIN" | "WAREHOUSE" | "OPS" | "AGENCY" | "INVENTORY" | "SYSTEM"; // inventory staff move no booking: they are here so a role can never fail to type

export interface Actor { role: ActorRole; userId?: string; houseId?: string | null }

export interface BookingState {
  id: string;
  status: BookingStatus;
  creatorId: string;
  houseId: string;
  pickupAt?: Date | null;
  returnAt?: Date | null;
}

export interface AuditEntry {
  actorId: string | null;
  action: string;
  entity: "Booking";
  entityId: string;
  before: { status: BookingStatus };
  after: { status: BookingStatus } & Record<string, unknown>;
}

export class TransitionError extends Error {
  constructor(message: string, public code: "ILLEGAL_MOVE" | "FORBIDDEN" | "INVALID") {
    super(message);
    this.name = "TransitionError";
  }
}

interface Rule { from: BookingStatus[]; to: BookingStatus; actors: ActorRole[] }

const RULES: Record<BookingEvent, Rule> = {
  SUBMIT: { from: ["DRAFT"], to: "PENDING_APPROVAL", actors: ["CREATOR"] },
  APPROVE: { from: ["PENDING_APPROVAL"], to: "APPROVED", actors: ["HOUSE_ADMIN"] },
  REJECT: { from: ["PENDING_APPROVAL"], to: "REJECTED", actors: ["HOUSE_ADMIN"] },
  FUND: { from: ["APPROVED"], to: "FUNDED", actors: ["SYSTEM"] },
  PICK_UP: { from: ["FUNDED"], to: "PICKED_UP", actors: ["WAREHOUSE", "HOUSE_ADMIN"] },
  RETURN: { from: ["PICKED_UP"], to: "RETURNED_PENDING_INSPECTION", actors: ["WAREHOUSE", "HOUSE_ADMIN"] },
  INSPECT: { from: ["RETURNED_PENDING_INSPECTION"], to: "INSPECTED", actors: ["WAREHOUSE", "HOUSE_ADMIN"] },
  SETTLE: { from: ["INSPECTED"], to: "SETTLED", actors: ["HOUSE_ADMIN", "SYSTEM"] },
  CANCEL: { from: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "FUNDED"], to: "CANCELLED", actors: ["CREATOR", "HOUSE_ADMIN", "OPS"] },
};

export const TERMINAL: BookingStatus[] = ["SETTLED", "REJECTED", "CANCELLED"];

export function canTransition(status: BookingStatus, event: BookingEvent): boolean {
  return RULES[event].from.includes(status);
}

/** Events a given status accepts, for building UI without re-stating the rules. */
export function allowedEvents(status: BookingStatus): BookingEvent[] {
  return (Object.keys(RULES) as BookingEvent[]).filter((e) => RULES[e].from.includes(status));
}

export function transition(
  booking: BookingState,
  event: BookingEvent,
  actor: Actor,
  payload: { reason?: string; [k: string]: unknown } = {},
): { to: BookingStatus; audit: AuditEntry } {
  const rule = RULES[event];

  if (!rule.from.includes(booking.status)) {
    throw new TransitionError(`This booking is ${label(booking.status)}, so it cannot be ${past(event)} now.`, "ILLEGAL_MOVE");
  }
  if (!rule.actors.includes(actor.role)) {
    throw new TransitionError("You do not have access to do that.", "FORBIDDEN");
  }
  // Ownership: the server never trusts a role alone.
  if (actor.role === "CREATOR" && actor.userId !== booking.creatorId) throw new TransitionError("You do not have access to do that.", "FORBIDDEN");
  if ((actor.role === "HOUSE_ADMIN" || actor.role === "WAREHOUSE") && actor.houseId !== booking.houseId) throw new TransitionError("You do not have access to do that.", "FORBIDDEN");

  if (event === "SUBMIT") {
    if (!booking.pickupAt || !booking.returnAt) throw new TransitionError("Choose pickup and return dates first.", "INVALID");
    if (booking.returnAt <= booking.pickupAt) throw new TransitionError("The return date needs to be after the pickup date.", "INVALID");
  }
  if (event === "REJECT" && !payload.reason?.trim()) throw new TransitionError("Add a reason so the creator knows what happened.", "INVALID");

  const audit: AuditEntry = {
    actorId: actor.userId ?? null,
    action: `booking.${event.toLowerCase()}`,
    entity: "Booking",
    entityId: booking.id,
    before: { status: booking.status },
    after: { status: rule.to, ...payload },
  };
  return { to: rule.to, audit };
}

const WORDS: Record<BookingStatus, string> = {
  DRAFT: "a draft", PENDING_APPROVAL: "waiting for approval", APPROVED: "approved", FUNDED: "funded", PICKED_UP: "out on shoot",
  RETURNED_PENDING_INSPECTION: "waiting for inspection", INSPECTED: "inspected", SETTLED: "settled", REJECTED: "rejected", CANCELLED: "cancelled",
};
const label = (s: BookingStatus) => WORDS[s];
const PAST: Record<BookingEvent, string> = {
  SUBMIT: "submitted", APPROVE: "approved", REJECT: "rejected", FUND: "funded", PICK_UP: "picked up", RETURN: "returned", INSPECT: "inspected", SETTLE: "settled", CANCEL: "cancelled",
};
const past = (e: BookingEvent) => PAST[e];
