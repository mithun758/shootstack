import "server-only";
import { randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./client";
import { listReservations, OverlapError, reserveItems, toPeriod } from "./reservations";
import { transition, TransitionError, type Actor, type BookingEvent, type BookingState } from "@/lib/domain/booking";
import { checkAvailability, unavailableMessage } from "@/lib/domain/availability";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { bookingWindow, kitSummary, lineRentalPaise, rentalDays } from "@/lib/domain/pricing";
import { bookingEligibility } from "@/lib/domain/eligibility";
import { suggestKit } from "@/lib/domain/kit";
import { autoKit, bestHouse } from "@/lib/domain/auto-kit";
import type { Extracted } from "@/lib/domain/brief-extract";
import { notifyTransition } from "@/lib/services/status-notifications";
import { notifyAll } from "@/lib/services/notifications";
import { announce } from "@/lib/services/live";
import { syncJobs } from "./jobs";
import { scope } from "@/lib/events";
import type { SessionUser } from "@/lib/auth/session";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
const newCode = () => "SS-" + Array.from({ length: 5 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

type Tx = Prisma.TransactionClient;

/** The single place a booking's status changes in the database: rules from the domain, audit row alongside. */
export async function applyTransition(
  tx: Tx, booking: BookingState, event: BookingEvent, actor: Actor, payload: { reason?: string; [k: string]: unknown } = {},
  extra: Prisma.BookingUpdateManyMutationInput = {},
) {
  const { to, audit } = transition(booking, event, actor, payload);
  // Guarded on the current status so two simultaneous moves cannot both win.
  const r = await tx.booking.updateMany({ where: { id: booking.id, status: booking.status }, data: { status: to, ...extra } });
  if (r.count !== 1) throw new TransitionError("This booking just changed. Refresh to see the latest.", "ILLEGAL_MOVE");
  await tx.auditLog.create({ data: { actorId: audit.actorId, action: audit.action, entity: audit.entity, entityId: audit.entityId, before: audit.before, after: audit.after as Prisma.InputJsonObject } });
  // Every status change tells the people it concerns, in the same transaction as the change itself.
  await notifyTransition(tx, booking.id, event, { actorId: audit.actorId, reason: typeof payload.reason === "string" ? payload.reason : undefined, partial: payload.partial === true, quotePaise: typeof payload.quotePaise === "number" ? payload.quotePaise : undefined });
  const who = await tx.booking.findUnique({ where: { id: booking.id }, select: { creatorId: true, houseId: true } });
  if (who) await announce(tx, [scope.user(who.creatorId), scope.house(who.houseId)]); // the calendar, Today and the order itself all change
  await syncJobs(tx, booking.id); // the warehouse's jobs follow the order
  return to;
}

const actorOf = (u: SessionUser): Actor => ({ role: u.role, userId: u.id, houseId: u.houseId });
const stateOf = (b: { id: string; status: never | string; creatorId: string; houseId: string; pickupAt: Date | null; returnAt: Date | null }): BookingState => b as BookingState;

// ───────────────────────── Ops: build and send a kit ─────────────────────────

export async function listKitQueue() {
  return db.brief.findMany({
    relationLoadStrategy: "join", where: { status: "SUBMITTED" }, orderBy: { createdAt: "asc" },
    include: { creator: { select: { name: true, socialHandle: true } } },
  });
}

export async function houseOptionsForKit(shootType: string) {
  const [houses, template] = await Promise.all([
    db.rentalHouse.findMany({ relationLoadStrategy: "join", orderBy: { name: "asc" }, include: { items: { where: { status: "AVAILABLE" }, orderBy: [{ category: "asc" }, { name: "asc" }] } } }),
    db.kitTemplate.findUnique({ where: { shootType } }),
  ]);
  const lines = (template?.lines ?? []) as { category: string; qty: number }[];
  return houses.map((h) => {
    const s = suggestKit(lines, h.items);
    return { id: h.id, name: h.name, suggested: s.pickedIds, missing: s.missing, items: h.items.map((i) => ({ id: i.id, name: i.name, category: i.category, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) })) };
  });
}

export async function sendKit(ops: SessionUser, args: { briefId: string; houseId: string; itemIds: string[] }): Promise<Result<{ bookingId: string }>> {
  if (ops.role !== "OPS") return fail("You do not have access to do that.");
  if (args.itemIds.length === 0) return fail("Add at least one item to the kit.");
  try {
    return await db.$transaction(async (tx) => {
      const brief = await tx.brief.findUnique({ where: { id: args.briefId } });
      if (!brief || brief.status !== "SUBMITTED") return fail("This brief already has a kit.");
      const items = await tx.item.findMany({ where: { id: { in: args.itemIds }, houseId: args.houseId, status: "AVAILABLE" } });
      if (items.length !== new Set(args.itemIds).size) return fail("Some of those items are not available from this house.");
      const booking = await tx.booking.create({
        data: {
          code: newCode(), creatorId: brief.creatorId, houseId: args.houseId, briefId: brief.id, status: "DRAFT",
          items: { create: items.map((i) => ({ itemId: i.id, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) })) },
        },
      });
      await tx.brief.update({ where: { id: brief.id }, data: { status: "KIT_SENT" } });
      await tx.auditLog.create({ data: { actorId: ops.id, action: "kit.sent", entity: "Booking", entityId: booking.id, after: { briefId: brief.id, houseId: args.houseId, items: items.length } } });
      const house = await tx.rentalHouse.findUniqueOrThrow({ where: { id: args.houseId }, select: { name: true } });
      await notifyAll(tx, [{ userId: brief.creatorId, type: "KIT_READY", payload: { bookingId: booking.id, code: booking.code, houseName: house.name, href: `/shoots/${brief.id}` } }]);
      return { ok: true as const, bookingId: booking.id };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail("That kit was just sent. Refresh the queue.");
    throw e;
  }
}

// ───────────────────────── Creator: a brief becomes a kit at once ─────────────────────────

/**
 * Builds the kit from the brief as soon as it is read, so the renter never waits for a person. Ops can still change
 * a kit afterwards: the booking is an ordinary draft. Everything happens in one transaction, so a brief without a
 * kit can never be left behind.
 */
export async function createBriefWithKit(
  user: SessionUser,
  input: { shootType: string; notes: string; filePath: string | null; extracted: Pick<Extracted, "light"> },
): Promise<Result<{ briefId: string; bookingId: string }>> {
  // A renter whose ID is still being checked can build a kit and see prices. Only placing the order is held back (requestBooking).
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");

  const [houses, template] = await Promise.all([
    db.rentalHouse.findMany({ relationLoadStrategy: "join", orderBy: { name: "asc" }, include: { items: { where: { status: "AVAILABLE" } } } }),
    db.kitTemplate.findUnique({ where: { shootType: input.shootType } }),
  ]);
  const lines = (template?.lines ?? []) as { category: string; qty: number }[];
  const options = houses.map((h) => {
    const k = autoKit(lines, h.items.map((i) => ({ id: i.id, category: i.category, name: i.name, status: i.status, dayRatePaise: i.dayRateInrPaise })), input.extracted);
    return { house: h, pickedIds: k.pickedIds, missing: k.missing.reduce((n, m) => n + m.qty, 0), name: h.name };
  }).filter((o) => o.pickedIds.length > 0);
  const best = bestHouse(options);
  if (!best) return fail("No rental house has gear free for that kind of shoot right now. Try again soon.");

  return db.$transaction(async (tx) => {
    const brief = await tx.brief.create({ data: { creatorId: user.id, shootType: input.shootType, notes: input.notes, filePath: input.filePath, status: "KIT_SENT" } });
    const items = await tx.item.findMany({ where: { id: { in: best.pickedIds }, houseId: best.house.id, status: "AVAILABLE" } });
    const booking = await tx.booking.create({
      data: {
        code: newCode(), creatorId: user.id, houseId: best.house.id, briefId: brief.id, status: "DRAFT",
        items: { create: items.map((i) => ({ itemId: i.id, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) })) },
      },
    });
    await tx.auditLog.create({ data: { actorId: user.id, action: "kit.auto", entity: "Booking", entityId: booking.id, after: { briefId: brief.id, houseId: best.house.id, items: items.length, missing: best.missing } } });
    return { ok: true as const, briefId: brief.id, bookingId: booking.id };
  });
}

// ───────────────────────── Creator: shoots, kit, request ─────────────────────────

export function listCreatorShoots(creatorId: string) {
  return db.brief.findMany({
    relationLoadStrategy: "join", where: { creatorId }, orderBy: { createdAt: "desc" },
    include: { bookings: { select: { id: true, code: true, status: true, pickupAt: true, returnAt: true, _count: { select: { items: true } } } } },
  });
}

export async function getCreatorShoot(creatorId: string, briefId: string) {
  const brief = await db.brief.findFirst({ where: { id: briefId, creatorId } }); // ownership in the query
  if (!brief) return null;
  const booking = await db.booking.findFirst({
    relationLoadStrategy: "join", where: { briefId: brief.id, creatorId, status: { not: "CANCELLED" } },
    include: { house: { select: { id: true, name: true, bufferHours: true, pickupLocation: true } }, items: { include: { item: true }, orderBy: { item: { name: "asc" } } }, deposit: true },
  });
  return { brief, booking };
}

/** Items from the same house the creator could add to this kit. */
export function listAddableItems(houseId: string, excludeIds: string[]) {
  return db.item.findMany({ where: { houseId, status: "AVAILABLE", id: { notIn: excludeIds } }, orderBy: [{ category: "asc" }, { name: "asc" }] });
}

/** Days with at least one kit item already reserved, so the date picker can hatch them. Dates only, never who booked. */
export async function unavailableDays(itemIds: string[], from: Date, to: Date): Promise<string[]> {
  const rows = await listReservations(db, { itemIds, from, to });
  const days = new Set<string>();
  const { IST } = await import("@/lib/domain/time");
  for (const r of rows) {
    for (let t = r.start.getTime(); t < r.end.getTime(); t += 86_400_000) days.add(IST.dateKey(new Date(t)));
    days.add(IST.dateKey(new Date(r.end.getTime() - 1)));
  }
  return [...days];
}

async function ownDraft(tx: Tx, creatorId: string, bookingId: string) {
  return tx.booking.findFirst({ where: { id: bookingId, creatorId }, include: { items: true, house: true } });
}

export async function updateKit(user: SessionUser, bookingId: string, itemIds: string[]): Promise<Result> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  if (itemIds.length === 0) return fail("Keep at least one item in your kit.");
  return db.$transaction(async (tx) => {
    const booking = await ownDraft(tx, user.id, bookingId);
    if (!booking) return fail("We could not find that booking.");
    if (booking.status !== "DRAFT") return fail("This request has been sent, so the kit can no longer change.");
    const wanted = new Set(itemIds);
    const keep = booking.items.filter((l) => wanted.has(l.itemId));
    const have = new Set(keep.map((l) => l.itemId));
    const toAdd = [...wanted].filter((id) => !have.has(id));
    const added = toAdd.length ? await tx.item.findMany({ where: { id: { in: toAdd }, houseId: booking.houseId, status: "AVAILABLE" } }) : [];
    if (added.length !== toAdd.length) return fail("Some of those items are not available from this house.");
    await tx.bookingItem.deleteMany({ where: { bookingId, itemId: { notIn: [...wanted] } } });
    await tx.bookingItem.updateMany({ where: { bookingId, itemId: { in: [...wanted] }, suggested: true }, data: { suggested: false, must: true } }); // accepting a suggestion
    if (added.length) await tx.bookingItem.createMany({ data: added.map((i) => ({ bookingId, itemId: i.id, must: true, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) })) });
    return { ok: true as const };
  });
}

export async function requestBooking(user: SessionUser, args: { bookingId: string; pickupKey: string; returnKey: string; fundingMode: "AGENCY" | "CREATOR" }): Promise<Result<{ code: string }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const eligible = bookingEligibility(user.creator?.kycStatus);
  if (!eligible.ok) return fail(eligible.message);
  const win = bookingWindow(args.pickupKey, args.returnKey);
  if (!win.ok) return fail(win.message);

  try {
    return await db.$transaction(async (tx) => {
      const booking = await ownDraft(tx, user.id, args.bookingId);
      if (!booking) return fail("We could not find that booking.");
      if (booking.items.length === 0) return fail("Add at least one item to your kit.");

      // Early, friendly check. The real guard is the database constraint at approval.
      const items = await tx.item.findMany({ where: { id: { in: booking.items.map((l) => l.itemId) } } });
      const reservations = await listReservations(tx, { itemIds: items.map((i) => i.id), from: new Date(win.pickupAt.getTime() - 7 * 86_400_000), to: new Date(win.returnAt.getTime() + 7 * 86_400_000) });
      for (const item of items) {
        const verdict = checkAvailability({ itemStatus: item.status, pickupAt: win.pickupAt, returnAt: win.returnAt, bufferHours: booking.house.bufferHours, reservations: reservations.filter((r) => r.itemId === item.id).map(toPeriod) });
        if (!verdict.available) return fail(`${item.name}: ${unavailableMessage(verdict.reason)} Try different dates or remove it from your kit.`);
      }

      const state = { ...booking, pickupAt: win.pickupAt, returnAt: win.returnAt } as BookingState;
      await applyTransition(tx, state, "SUBMIT", actorOf(user), { fundingMode: args.fundingMode }, { pickupAt: win.pickupAt, returnAt: win.returnAt, fundingMode: args.fundingMode });
      return { ok: true as const, code: booking.code };
    });
  } catch (e) {
    if (e instanceof TransitionError) return fail(e.message);
    throw e;
  }
}

// ───────────────────────── House: inbox, approve, reject ─────────────────────────

export interface InboxLine {
  id: string; itemId: string; name: string; serial: string; category: string;
  dayRatePaise: number; depositPaise: number; rentalPaise: number;
  availability: { available: true } | { available: false; message: string };
  image: import("@/lib/gear-image").ResolvedImage | null;
}
export interface InboxRequest {
  id: string; code: string; creatorName: string; socialHandle: string; createdAt: Date;
  pickupAt: Date; returnAt: Date; days: number; fundingMode: string | null; lines: InboxLine[];
  rentalPaise: number; depositPaise: number;
}

/** Pending requests for one house, each line checked against the house's current reservations. */
export async function listInbox(houseId: string): Promise<InboxRequest[]> {
  const bookings = await db.booking.findMany({
    relationLoadStrategy: "join", where: { houseId, status: "PENDING_APPROVAL", pickupAt: { not: null }, returnAt: { not: null } }, orderBy: { createdAt: "asc" },
    include: { creator: { select: { name: true, socialHandle: true } }, house: { select: { bufferHours: true } }, items: { include: { item: true }, orderBy: { item: { name: "asc" } } } },
  });
  if (bookings.length === 0) return [];
  const itemIds = [...new Set(bookings.flatMap((b) => b.items.map((l) => l.itemId)))];
  const from = new Date(Math.min(...bookings.map((b) => b.pickupAt!.getTime())) - 7 * 86_400_000);
  const to = new Date(Math.max(...bookings.map((b) => b.returnAt!.getTime())) + 7 * 86_400_000);
  const reservations = await listReservations(db, { itemIds, from, to });
  const { resolveGear } = await import("./gear-images");
  const imgs = await resolveGear(bookings.flatMap((b) => b.items.map((l) => ({ id: l.itemId, name: l.item.name, category: l.item.category, modelKey: l.item.modelKey }))));

  return bookings.map((b) => {
    const days = rentalDays(b.pickupAt!, b.returnAt!);
    const lines: InboxLine[] = b.items.map((l) => {
      const v = checkAvailability({ itemStatus: l.item.status, pickupAt: b.pickupAt!, returnAt: b.returnAt!, bufferHours: b.house.bufferHours, reservations: reservations.filter((r) => r.itemId === l.itemId).map(toPeriod) });
      return { id: l.id, itemId: l.itemId, name: l.item.name, serial: l.item.serial, category: l.item.category, dayRatePaise: l.dayRatePaise, depositPaise: l.depositPaise, rentalPaise: lineRentalPaise(l.dayRatePaise, days), availability: v.available ? { available: true } : { available: false, message: unavailableMessage(v.reason) }, image: imgs[l.itemId]?.cover ?? null };
    });
    const sum = kitSummary(lines, days);
    return { id: b.id, code: b.code, creatorName: b.creator.name, socialHandle: b.creator.socialHandle, createdAt: b.createdAt, pickupAt: b.pickupAt!, returnAt: b.returnAt!, days, fundingMode: b.fundingMode, lines, rentalPaise: sum.rentalPaise ?? 0, depositPaise: sum.depositPaise };
  });
}

export type Decision = { kind: "all" } | { kind: "partial"; approvedLineIds: string[]; quotePaise: number };

export async function approveBooking(user: SessionUser, bookingId: string, decision: Decision): Promise<Result<{ status: "APPROVED"; quotePaise: number }>> {
  if (user.role !== "HOUSE_ADMIN" || !user.houseId) return fail("You do not have access to do that.");
  try {
    return await db.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({ where: { id: bookingId, houseId: user.houseId! }, include: { items: { include: { item: true } }, house: true } });
      if (!booking) return fail("We could not find that request.");
      if (booking.status !== "PENDING_APPROVAL" || !booking.pickupAt || !booking.returnAt) return fail(`This request is no longer waiting for approval.`);

      let approved = booking.items;
      if (decision.kind === "partial") {
        const ids = new Set(decision.approvedLineIds);
        approved = booking.items.filter((l) => ids.has(l.id));
        if (approved.length === 0) return fail("Choose at least one item to approve, or reject the request.");
        if (!Number.isInteger(decision.quotePaise) || decision.quotePaise <= 0) return fail("Enter a quote for the approved items.");
      }
      const days = rentalDays(booking.pickupAt, booking.returnAt);
      const computed = approved.reduce((s, l) => s + lineRentalPaise(l.dayRatePaise, days), 0);
      const quotePaise = decision.kind === "partial" ? decision.quotePaise : computed;

      // Reservations are created only here, on approval. The exclusion constraint is the final guard.
      await reserveItems(tx, { bookingId, itemIds: approved.map((l) => l.itemId), pickupAt: booking.pickupAt, returnAt: booking.returnAt, bufferHours: booking.house.bufferHours });
      const approvedIds = approved.map((l) => l.id);
      await tx.bookingItem.updateMany({ where: { bookingId, id: { in: approvedIds } }, data: { lineStatus: "APPROVED" } });
      await tx.bookingItem.updateMany({ where: { bookingId, id: { notIn: approvedIds } }, data: { lineStatus: "REJECTED" } });
      await applyTransition(tx, stateOf(booking), "APPROVE", actorOf(user), { partial: decision.kind === "partial", approvedItems: approvedIds.length, of: booking.items.length, quotePaise }, { quotePaise });
      return { ok: true as const, status: "APPROVED" as const, quotePaise };
    });
  } catch (e) {
    if (e instanceof OverlapError) return fail("This item was just booked for overlapping dates");
    if (e instanceof TransitionError) return fail(e.message);
    throw e;
  }
}

export async function rejectBooking(user: SessionUser, bookingId: string, reason: string): Promise<Result> {
  if (user.role !== "HOUSE_ADMIN" || !user.houseId) return fail("You do not have access to do that.");
  try {
    return await db.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({ where: { id: bookingId, houseId: user.houseId! } });
      if (!booking) return fail("We could not find that request.");
      await tx.bookingItem.updateMany({ where: { bookingId }, data: { lineStatus: "REJECTED" } });
      await applyTransition(tx, stateOf(booking), "REJECT", actorOf(user), { reason: reason.trim() }, { rejectionReason: reason.trim() });
      return { ok: true as const };
    });
  } catch (e) {
    if (e instanceof TransitionError) return fail(e.message);
    throw e;
  }
}
