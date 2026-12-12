import { announce } from "@/lib/services/live";
import { scope } from "@/lib/events";
import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./client";
import { applyTransition, type Result } from "./bookings";
import { evaluateScan, MAX_PHOTOS_PER_HANDOVER, requiredShots, SHOT_HELP, SHOT_LABEL, validateHandover, type Checklist, type Condition, type Phase, type ScanCode, type ShotKey } from "@/lib/domain/handover";
import { bookingLateFeePaise, isOverdue } from "@/lib/domain/lateFees";
import { IST, addDays, istDayStart } from "@/lib/domain/time";
import { TransitionError } from "@/lib/domain/booking";
import { handoverReadiness } from "@/lib/domain/jobs";
import { emit } from "@/lib/services/emit";
import type { SessionUser } from "@/lib/auth/session";

type Tx = Prisma.TransactionClient;
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });
const staffOnly = (u: SessionUser) => u.role === "WAREHOUSE" && !!u.houseId;

/** Where condition photos live. The path itself says which booking, item, phase and shot, so it can be checked. */
export const handoverPrefix = (houseId: string, bookingId: string, itemId: string, phase: Phase) => `houses/${houseId}/bookings/${bookingId}/${itemId}/${phase.toLowerCase()}/`;
export const shotOf = (path: string): string | null => /\/([a-z]+)-[0-9a-f-]{36}\.(jpg|png|webp)$/.exec(path)?.[1] ?? null;

// ───────────────────────── The scan home screen ─────────────────────────

export interface ScanBooking {
  id: string; code: string; renterName: string; status: string; pickupAt: string | null; returnAt: string | null; overdue: boolean; lateFeePaise: number;
  lines: { id: string; itemId: string; name: string; handedOver: boolean; returned: boolean }[];
}

/** Today's pickups and everything out on a shoot, for this staff member's house only. */
export async function scanHome(user: SessionUser, now = new Date()): Promise<{ pickups: ScanBooking[]; out: ScanBooking[] }> {
  if (!staffOnly(user)) return { pickups: [], out: [] };
  const dayStart = istDayStart(IST.dateKey(now));
  const bookings = await db.booking.findMany({
    relationLoadStrategy: "join", where: { houseId: user.houseId!, OR: [{ status: "FUNDED", pickupAt: { gte: dayStart, lt: addDays(dayStart, 1) } }, { status: "PICKED_UP" }] },
    orderBy: { returnAt: "asc" },
    include: { creator: { select: { name: true } }, items: { where: { lineStatus: "APPROVED" }, include: { item: { select: { name: true } }, handovers: { select: { type: true } } }, orderBy: { item: { name: "asc" } } } },
  });
  const dto = (b: (typeof bookings)[number]): ScanBooking => ({
    id: b.id, code: b.code, renterName: b.creator.name, status: b.status, pickupAt: b.pickupAt?.toISOString() ?? null, returnAt: b.returnAt?.toISOString() ?? null,
    overdue: b.status === "PICKED_UP" && !!b.returnAt && isOverdue(now, b.returnAt, false), lateFeePaise: b.lateFeePaise,
    lines: b.items.map((l) => ({ id: l.id, itemId: l.itemId, name: l.item.name, handedOver: l.handovers.some((h) => h.type === "PICKUP"), returned: l.handovers.some((h) => h.type === "RETURN") })),
  });
  return { pickups: bookings.filter((b) => b.status === "FUNDED").map(dto), out: bookings.filter((b) => b.status === "PICKED_UP").map(dto) };
}

// ───────────────────────── Scanning an item ─────────────────────────

export interface HandoverTask {
  phase: Phase; bookingId: string; bookingCode: string; renterName: string;
  itemId: string; lineId: string; name: string; serial: string; category: string; components: string[];
  shots: { key: ShotKey; label: string; help: string }[];
  /** The condition noted when it went out, so the person returning it can compare. */
  pickupNote: { condition: Condition; notes: string | null } | null;
}

export type ScanOutcome = { ok: true; task: HandoverTask } | { ok: false; code: Exclude<ScanCode, "OK">; message: string };

const normaliseCode = (raw: string) => raw.trim().toUpperCase();

async function contextFor(user: SessionUser, bookingId: string, code: string, now: Date) {
  const booking = await db.booking.findFirst({
    where: { id: bookingId, houseId: user.houseId! }, // staff only ever see their own house's bookings
    include: { creator: { select: { name: true } }, items: { include: { handovers: true } } },
  });
  if (!booking) return null;
  const item = code ? await db.item.findUnique({ where: { qrCode: normaliseCode(code) } }) : null;
  const line = item ? booking.items.find((l) => l.itemId === item.id) ?? null : null;
  let elsewhere: { renterName: string; pickupAt: Date | null } | null = null;
  if (item && !line && item.houseId === user.houseId) {
    const other = await db.bookingItem.findFirst({ where: { itemId: item.id, booking: { houseId: user.houseId!, id: { not: booking.id }, status: { in: ["APPROVED", "FUNDED", "PICKED_UP"] } }, lineStatus: "APPROVED" }, include: { booking: { include: { creator: { select: { name: true } } } } } });
    if (other) elsewhere = { renterName: other.booking.creator.name, pickupAt: other.booking.pickupAt };
  }
  return { booking, item, line, elsewhere, now };
}

/**
 * An order that went through the warehouse's pick cannot go out until it is packed, funded and the customer has chosen a
 * pickup slot. Orders that never had a pick job (made before jobs existed) are not held up.
 */
export async function pickupBlock(bookingId: string): Promise<string | null> {
  const [pick, b] = await Promise.all([db.job.findFirst({ where: { bookingId, type: "PICK" }, select: { id: true } }), db.booking.findUnique({ where: { id: bookingId }, select: { status: true, packedAt: true, pickupSlot: true } })]);
  if (!pick || !b) return null;
  const r = handoverReadiness(b);
  return r.ready ? null : r.label;
}

/** The server decides, using its own clock, whether this scan is allowed. The client only shows the answer. */
export async function beginScan(user: SessionUser, args: { bookingId: string; phase: Phase; code: string }): Promise<ScanOutcome | { ok: false; code: "NOT_ACTIVE"; message: string }> {
  if (!staffOnly(user)) return { ok: false, code: "NOT_ACTIVE", message: "You do not have access to do that." };
  const now = new Date();
  const ctx = await contextFor(user, args.bookingId, args.code, now);
  if (!ctx) return { ok: false, code: "NOT_ACTIVE", message: "We could not find that booking in your house." };
  const { booking, item, line } = ctx;
  if (args.phase === "PICKUP") { const hold = await pickupBlock(booking.id); if (hold) return { ok: false, code: "NOT_ACTIVE", message: `${hold}. This order cannot go out yet.` }; }
  const verdict = evaluateScan(args.phase, {
    now, staffHouseId: user.houseId!,
    booking: { status: booking.status, houseId: booking.houseId, pickupAt: booking.pickupAt, renterName: booking.creator.name },
    item: item ? { name: item.name, houseId: item.houseId, status: item.status } : null,
    line: line ? { lineStatus: line.lineStatus, handedOver: line.handovers.some((h) => h.type === "PICKUP"), returned: line.handovers.some((h) => h.type === "RETURN") } : null,
    elsewhere: ctx.elsewhere,
  });
  if (!verdict.ok) return verdict;
  const pickup = line!.handovers.find((h) => h.type === "PICKUP");
  return {
    ok: true,
    task: {
      phase: args.phase, bookingId: booking.id, bookingCode: booking.code, renterName: booking.creator.name,
      itemId: item!.id, lineId: line!.id, name: item!.name, serial: item!.serial, category: item!.category, components: item!.components,
      shots: requiredShots(item!.category).map((key) => ({ key, label: SHOT_LABEL[key], help: SHOT_HELP[key] })),
      pickupNote: pickup && args.phase === "RETURN" ? { condition: pickup.condition, notes: pickup.notes } : null,
    },
  };
}

// ───────────────────────── Completing a handover ─────────────────────────

export interface HandoverInput { bookingId: string; itemId: string; phase: Phase; checklist: Checklist; photoPaths: string[]; condition: Condition; notes: string }
export type HandoverResult = Result<{ completedBooking: boolean; scannedAt: string; lateFeePaise: number }> | { ok: false; message: string; errors: Record<string, string> };

export async function confirmHandover(user: SessionUser, i: HandoverInput): Promise<HandoverResult> {
  if (!staffOnly(user)) return fail("You do not have access to do that.");
  const houseId = user.houseId!;
  const booking = await db.booking.findFirst({ where: { id: i.bookingId, houseId }, include: { creator: { select: { name: true } }, house: true, items: { include: { item: true, handovers: true } } } });
  if (!booking) return fail("We could not find that booking in your house.");
  const line = booking.items.find((l) => l.itemId === i.itemId);
  const item = line?.item;

  // Re-check everything the scan checked. A stale screen can never push a bad handover through.
  const now = new Date();
  const verdict = evaluateScan(i.phase, {
    now, staffHouseId: houseId,
    booking: { status: booking.status, houseId: booking.houseId, pickupAt: booking.pickupAt, renterName: booking.creator.name },
    item: item ? { name: item.name, houseId: item.houseId, status: item.status } : null,
    line: line ? { lineStatus: line.lineStatus, handedOver: line.handovers.some((h) => h.type === "PICKUP"), returned: line.handovers.some((h) => h.type === "RETURN") } : null,
  });
  if (!verdict.ok) return fail(verdict.message);

  if (i.phase === "PICKUP") { const hold = await pickupBlock(booking.id); if (hold) return fail(`${hold}. This order cannot go out yet.`); }

  // Photos must be ones this booking, item and phase actually uploaded, and cover every required shot.
  const prefix = handoverPrefix(houseId, booking.id, item!.id, i.phase);
  if (i.photoPaths.length > MAX_PHOTOS_PER_HANDOVER || new Set(i.photoPaths).size !== i.photoPaths.length) return fail("Check the photos and try again.");
  if (i.photoPaths.some((p) => !p.startsWith(prefix))) return fail("One of those photos does not belong to this item. Take it again.");
  const shotsProvided = i.photoPaths.map(shotOf).filter((s): s is string => !!s);

  const check = validateHandover({ components: item!.components, checklist: i.checklist, category: item!.category, shotsProvided, condition: i.condition, notes: i.notes });
  if (!check.ok) return { ok: false, message: Object.values(check.errors)[0] ?? "Check the details and try again.", errors: check.errors as Record<string, string> };

  const missing = item!.components.filter((c) => i.checklist[c] === "missing");
  try {
    return await db.$transaction(async (tx) => {
      const h = await tx.handover.create({
        data: { bookingItemId: line!.id, type: i.phase, scannedBy: user.id, checklist: i.checklist as Prisma.InputJsonObject, photoPaths: i.photoPaths, condition: i.condition, notes: i.notes.trim() || null }, // scannedAt: the database clock
      });
      await tx.passportEntry.create({
        data: {
          itemId: item!.id, bookingId: booking.id, kind: "HANDOVER",
          payload: { handoverId: h.id, phase: i.phase, bookingCode: booking.code, renterName: booking.creator.name, condition: i.condition, notes: h.notes, components: item!.components.length, missing, photoPaths: i.photoPaths, at: h.scannedAt.toISOString() },
        },
      });

      await announce(tx, [scope.user(booking.creatorId), scope.house(booking.houseId)]); // each scanned item shows up for the renter as it happens
      const handedOver = await tx.handover.findMany({ where: { type: i.phase, bookingItem: { bookingId: booking.id, lineStatus: "APPROVED" } }, select: { bookingItemId: true, scannedAt: true, bookingItem: { select: { dayRatePaise: true } } } });
      const approvedLines = booking.items.filter((l) => l.lineStatus === "APPROVED");
      const done = approvedLines.every((l) => handedOver.some((x) => x.bookingItemId === l.id));
      if (!done) await emit(tx, i.phase === "PICKUP" ? "handover.scanned" : "return.scanned", { bookingId: booking.id, code: booking.code, briefId: booking.briefId, renterId: booking.creatorId, renterName: booking.creator.name, houseId: booking.houseId }, { done: handedOver.length, total: approvedLines.length, itemName: item!.name });

      let lateFeePaise = booking.lateFeePaise;
      if (i.phase === "RETURN" && booking.returnAt) {
        // Each item is charged up to its own return, and the rest up to now.
        const returnedAt = new Map(handedOver.map((x) => [x.bookingItemId, x.scannedAt]));
        lateFeePaise = bookingLateFeePaise(approvedLines.map((l) => ({ dayRatePaise: l.dayRatePaise, returnedAt: returnedAt.get(l.id) ?? null })), { returnAt: booking.returnAt, now: h.scannedAt, pct: booking.house.lateFeePerDayPct, graceMinutes: booking.house.lateGraceMinutes });
        await tx.booking.update({ where: { id: booking.id }, data: { lateFeePaise, overdue: done ? false : booking.overdue } });
      }

      if (done) {
        const actor = { role: "WAREHOUSE" as const, userId: user.id, houseId };
        await applyTransition(tx, booking as never, i.phase === "PICKUP" ? "PICK_UP" : "RETURN", actor, i.phase === "RETURN" ? { lateFeePaise } : {});
      }
      return { ok: true as const, completedBooking: done, scannedAt: h.scannedAt.toISOString(), lateFeePaise };
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail(`${item!.name} was just ${i.phase === "PICKUP" ? "handed over" : "returned"} on another device.`);
    if (e instanceof TransitionError) return fail(e.message);
    throw e;
  }
}

export type { Tx };
