import "server-only";
import { db } from "./client";
import { IST, addDays, istDayStart } from "@/lib/domain/time";
import { isOverdue } from "@/lib/domain/lateFees";

export interface BoardCard {
  id: string; code: string; renter: string; items: number; status: string; at: string | null;
  done: boolean; overdue: boolean; lateFeePaise: number; rentalPaise: number; depositPaise: number; depositState: "HELD" | "AWAITING" | "SETTLED" | "NONE";
}
export interface Board {
  dateLabel: string;
  pickups: BoardCard[]; returns: BoardCard[]; overdue: BoardCard[];
  summary: { pickupsTotal: number; pickupsLeft: number; returnsTotal: number; returnsLeft: number; overdueCount: number; lateFeesPaise: number; requestsWaiting: number; depositsHeldPaise: number };
}

const LIVE = ["APPROVED", "FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"] as const;

/** What is happening at one house today, in India's day. Scoped to the house in every query. */
export async function todayBoard(houseId: string, now: Date = new Date()): Promise<Board> {
  const start = istDayStart(IST.dateKey(now)), end = addDays(start, 1);
  const include = { creator: { select: { name: true } }, deposit: true, items: { where: { lineStatus: "APPROVED" as const }, select: { depositPaise: true } } };
  const [pickupRows, returnRows, overdueRows, requestsWaiting, held] = await Promise.all([
    db.booking.findMany({ relationLoadStrategy: "join", where: { houseId, status: { in: [...LIVE] }, pickupAt: { gte: start, lt: end } }, orderBy: { pickupAt: "asc" }, include }),
    db.booking.findMany({ relationLoadStrategy: "join", where: { houseId, status: { in: ["PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"] }, returnAt: { gte: start, lt: end } }, orderBy: { returnAt: "asc" }, include }),
    db.booking.findMany({ relationLoadStrategy: "join", where: { houseId, status: "PICKED_UP", returnAt: { lt: now } }, orderBy: { returnAt: "asc" }, include }),
    db.booking.count({ where: { houseId, status: "PENDING_APPROVAL" } }),
    db.deposit.aggregate({ where: { status: "HELD", booking: { houseId } }, _sum: { heldPaise: true } }),
  ]);

  type Row = (typeof pickupRows)[number];
  const card = (b: Row, at: Date | null, done: boolean): BoardCard => {
    const expected = b.items.reduce((s, l) => s + l.depositPaise, 0);
    return {
      id: b.id, code: b.code, renter: b.creator.name, items: b.items.length, status: b.status, at: at?.toISOString() ?? null, done,
      overdue: b.status === "PICKED_UP" && !!b.returnAt && isOverdue(now, b.returnAt, false), lateFeePaise: b.lateFeePaise, rentalPaise: b.quotePaise ?? 0,
      depositPaise: b.deposit?.heldPaise ?? expected,
      depositState: b.deposit ? (b.deposit.status === "HELD" ? "HELD" : "SETTLED") : expected > 0 ? "AWAITING" : "NONE",
    };
  };
  const overdueIds = new Set(overdueRows.map((b) => b.id));
  const pickups = pickupRows.map((b) => card(b, b.pickupAt, b.status !== "APPROVED" && b.status !== "FUNDED"));
  // A return whose time has already passed is Overdue, not "still to come today".
  const returns = returnRows.filter((b) => !overdueIds.has(b.id)).map((b) => card(b, b.returnAt, b.status !== "PICKED_UP"));
  const overdue = overdueRows.map((b) => card(b, b.returnAt, false));
  const dateLabel = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now);
  return {
    dateLabel, pickups, returns, overdue,
    summary: {
      pickupsTotal: pickups.length, pickupsLeft: pickups.filter((c) => !c.done).length,
      returnsTotal: returns.length, returnsLeft: returns.filter((c) => !c.done).length,
      overdueCount: overdue.length, lateFeesPaise: overdue.reduce((s, c) => s + c.lateFeePaise, 0),
      requestsWaiting, depositsHeldPaise: held._sum.heldPaise ?? 0,
    },
  };
}

export interface Peek {
  id: string; code: string; renter: string; status: string; pickupAt: string | null; returnAt: string | null; fundingMode: string | null;
  houseName: string; rentalPaise: number; lateFeePaise: number; lines: { name: string; serial: string; depositPaise: number; lineStatus: string }[];
  deposit: { heldPaise: number; deductedPaise: number; refundedPaise: number; status: string } | null; depositExpectedPaise: number;
}

export async function peekBooking(houseId: string, bookingId: string): Promise<Peek | null> {
  const b = await db.booking.findFirst({ relationLoadStrategy: "join", where: { id: bookingId, houseId }, include: { creator: { select: { name: true } }, house: { select: { name: true } }, deposit: true, items: { include: { item: { select: { name: true, serial: true } } }, orderBy: { item: { name: "asc" } } } } });
  if (!b) return null;
  const approved = b.items.filter((l) => l.lineStatus === "APPROVED");
  return {
    id: b.id, code: b.code, renter: b.creator.name, status: b.status, pickupAt: b.pickupAt?.toISOString() ?? null, returnAt: b.returnAt?.toISOString() ?? null, fundingMode: b.fundingMode,
    houseName: b.house.name, rentalPaise: b.quotePaise ?? 0, lateFeePaise: b.lateFeePaise,
    lines: (approved.length ? approved : b.items).map((l) => ({ name: l.item.name, serial: l.item.serial, depositPaise: l.depositPaise, lineStatus: l.lineStatus })),
    deposit: b.deposit ? { heldPaise: b.deposit.heldPaise, deductedPaise: b.deposit.deductedPaise, refundedPaise: b.deposit.refundedPaise, status: b.deposit.status } : null,
    depositExpectedPaise: approved.reduce((s, l) => s + l.depositPaise, 0),
  };
}

/** For ⌘K: bookings and items in this house that match, a few of each. */
export async function searchHouse(houseId: string, q: string) {
  const term = q.trim();
  if (term.length < 2) return { bookings: [], items: [] };
  const [bookings, items] = await Promise.all([
    db.booking.findMany({ where: { houseId, status: { not: "DRAFT" }, OR: [{ code: { contains: term, mode: "insensitive" } }, { creator: { name: { contains: term, mode: "insensitive" } } }] }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, code: true, status: true, creator: { select: { name: true } } } }),
    db.item.findMany({ where: { houseId, OR: [{ name: { contains: term, mode: "insensitive" } }, { serial: { contains: term, mode: "insensitive" } }] }, take: 5, orderBy: { name: "asc" }, select: { id: true, name: true, serial: true } }),
  ]);
  return { bookings: bookings.map((b) => ({ id: b.id, code: b.code, renter: b.creator.name, status: b.status })), items };
}
