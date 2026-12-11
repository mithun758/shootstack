import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./client";
import { applyTransition, type Result } from "./bookings";
import { TransitionError } from "@/lib/domain/booking";
import { canRespond, canSettle, totalPaise, validateConcern, validateResponse, validateSettlement, type ConcernLine } from "@/lib/domain/concern";
import { settledDepositStatus } from "@/lib/domain/deposit";
import { getPaymentProvider, PaymentProviderError } from "@/lib/services/payments";
import { BUCKETS, storage } from "@/lib/services/storage";
import { notify, notifyMany } from "@/lib/services/notifications";
import { shotOf } from "./handovers";
import { formatInr } from "@/lib/domain/money";
import type { SessionUser } from "@/lib/auth/session";

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });
const isAdmin = (u: SessionUser) => u.role === "HOUSE_ADMIN" && !!u.houseId;
const actorOf = (u: SessionUser) => ({ role: u.role, userId: u.id, houseId: u.houseId });

async function sign(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths)];
  return unique.length ? storage.signedUrls(BUCKETS.conditionPhotos, unique).catch(() => ({})) : {};
}
const photoDto = (paths: string[], urls: Record<string, string>) => paths.map((p) => ({ path: p, url: urls[p] ?? null, shot: shotOf(p) }));

// ───────────────────────── Reading ─────────────────────────

export interface HandoverView { condition: "OK" | "DAMAGED"; notes: string | null; scannedAt: string; missing: string[]; photos: { path: string; url: string | null; shot: string | null }[] }
export interface ReturnLineView { lineId: string; itemId: string; name: string; serial: string; category: string; pickup: HandoverView | null; ret: HandoverView | null }

const missingOf = (checklist: unknown): string[] => Object.entries((checklist ?? {}) as Record<string, string>).filter(([, v]) => v === "missing").map(([k]) => k);

async function loadBooking(where: Prisma.BookingWhereInput) {
  return db.booking.findFirst({
    relationLoadStrategy: "join", where,
    include: {
      creator: { select: { name: true } }, house: { select: { name: true } }, deposit: true, concern: true,
      items: { where: { lineStatus: "APPROVED" }, orderBy: { item: { name: "asc" } }, include: { item: true, handovers: true } },
      payments: { where: { kind: "DEPOSIT", status: "PAID" } },
    },
  });
}

export async function lineViews(b: NonNullable<Awaited<ReturnType<typeof loadBooking>>>): Promise<ReturnLineView[]> {
  const urls = await sign(b.items.flatMap((l) => l.handovers.flatMap((h) => h.photoPaths)));
  const view = (h?: (typeof b.items)[number]["handovers"][number]): HandoverView | null =>
    h ? { condition: h.condition, notes: h.notes, scannedAt: h.scannedAt.toISOString(), missing: missingOf(h.checklist), photos: photoDto(h.photoPaths, urls) } : null;
  return b.items.map((l) => ({ lineId: l.id, itemId: l.itemId, name: l.item.name, serial: l.item.serial, category: l.item.category, pickup: view(l.handovers.find((h) => h.type === "PICKUP")), ret: view(l.handovers.find((h) => h.type === "RETURN")) }));
}

export interface ReturnRow {
  id: string; code: string; renterName: string; status: string; returnedAt: string | null; lateFeePaise: number; hasDamage: boolean;
  deposit: { heldPaise: number; deductedPaise: number; refundedPaise: number; status: string } | null;
  concern: { status: string; totalPaise: number } | null; refundPending: boolean;
}

export async function listReturns(houseId: string) {
  const bookings = await db.booking.findMany({
    relationLoadStrategy: "join", where: { houseId, status: { in: ["RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"] } },
    orderBy: { createdAt: "desc" }, take: 60,
    include: { creator: { select: { name: true } }, deposit: true, concern: true, items: { where: { lineStatus: "APPROVED" }, include: { handovers: { where: { type: "RETURN" } } } } },
  });
  const rows: ReturnRow[] = bookings.map((b) => {
    const rets = b.items.flatMap((l) => l.handovers);
    const lines = (b.concern?.lines ?? []) as unknown as ConcernLine[];
    return {
      id: b.id, code: b.code, renterName: b.creator.name, status: b.status, lateFeePaise: b.lateFeePaise,
      returnedAt: rets.length ? new Date(Math.max(...rets.map((h) => h.scannedAt.getTime()))).toISOString() : null,
      hasDamage: rets.some((h) => h.condition === "DAMAGED"),
      deposit: b.deposit ? { heldPaise: b.deposit.heldPaise, deductedPaise: b.deposit.deductedPaise, refundedPaise: b.deposit.refundedPaise, status: b.deposit.status } : null,
      concern: b.concern ? { status: b.concern.status, totalPaise: totalPaise(lines) } : null,
      refundPending: b.status === "INSPECTED" && !!b.deposit && b.deposit.status !== "HELD",
    };
  });
  return {
    awaiting: rows.filter((r) => r.status === "RETURNED_PENDING_INSPECTION" && (!r.concern || r.concern.status !== "SETTLED")),
    settled: rows.filter((r) => r.status === "SETTLED").slice(0, 10),
    refundPending: rows.filter((r) => r.refundPending),
  };
}

export async function getReturnDetail(houseId: string, bookingId: string) {
  const b = await loadBooking({ id: bookingId, houseId }); // scoped to the house in the query
  if (!b) return null;
  const lines = await lineViews(b);
  const concernLines = (b.concern?.lines ?? []) as unknown as ConcernLine[];
  const urls = await sign([...concernLines.flatMap((l) => l.evidencePaths), ...(((b.concern?.creatorResponse ?? {}) as { photoPaths?: string[] }).photoPaths ?? [])]);
  return {
    id: b.id, code: b.code, status: b.status, renterName: b.creator.name, lateFeePaise: b.lateFeePaise, returnAt: b.returnAt?.toISOString() ?? null,
    deposit: b.deposit ? { heldPaise: b.deposit.heldPaise, deductedPaise: b.deposit.deductedPaise, refundedPaise: b.deposit.refundedPaise, status: b.deposit.status } : null,
    lines,
    concern: b.concern ? {
      status: b.concern.status,
      lines: concernLines.map((l) => ({ ...l, evidence: photoDto(l.evidencePaths, urls) })),
      response: b.concern.creatorResponse ? { ...(b.concern.creatorResponse as { text: string; photoPaths: string[]; respondedAt: string }), photos: photoDto(((b.concern.creatorResponse as { photoPaths: string[] }).photoPaths ?? []), urls) } : null,
      finalLines: (b.concern.finalLines ?? null) as { itemId: string; amountPaise: number }[] | null,
    } : null,
  };
}

/** The creator's own view: itemised breakdown with before and after photos for each item. */
export async function getConcernForCreator(creatorId: string, bookingId: string) {
  const b = await loadBooking({ id: bookingId, creatorId });
  if (!b?.concern) return null;
  const lines = await lineViews(b);
  const concernLines = (b.concern.lines ?? []) as unknown as ConcernLine[];
  const urls = await sign([...concernLines.flatMap((l) => l.evidencePaths), ...(((b.concern.creatorResponse ?? {}) as { photoPaths?: string[] }).photoPaths ?? [])]);
  const resp = b.concern.creatorResponse as { text: string; photoPaths: string[] } | null;
  return {
    status: b.concern.status as "OPEN" | "CREATOR_RESPONDED" | "SETTLED",
    lines: concernLines.map((l) => ({ itemId: l.itemId, name: lines.find((x) => x.itemId === l.itemId)?.name ?? "Item", description: l.description, amountPaise: l.amountPaise, before: lines.find((x) => x.itemId === l.itemId)?.pickup?.photos ?? [], after: lines.find((x) => x.itemId === l.itemId)?.ret?.photos ?? [], evidence: photoDto(l.evidencePaths, urls) })),
    response: resp ? { text: resp.text, photos: photoDto(resp.photoPaths ?? [], urls) } : null,
    finalLines: (b.concern.finalLines ?? null) as { itemId: string; amountPaise: number }[] | null,
    deposit: b.deposit ? { heldPaise: b.deposit.heldPaise, deductedPaise: b.deposit.deductedPaise, refundedPaise: b.deposit.refundedPaise, status: b.deposit.status } : null,
  };
}

// ───────────────────────── Refunds: safe to retry ─────────────────────────

/**
 * Sends back whatever part of the deposit is still owed, then settles the booking. The deduction is already
 * recorded before this runs, so a provider failure leaves a visible "refund pending" that can simply be retried.
 */
async function refundRemainder(admin: SessionUser, bookingId: string): Promise<Result<{ refundedPaise: number }>> {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { house: { select: { name: true } }, deposit: true, payments: { where: { kind: "DEPOSIT", status: "PAID" } } } });
  if (!b) return fail("We could not find that booking.");
  const dep = b.deposit;
  const owed = dep ? dep.heldPaise - dep.deductedPaise - dep.refundedPaise : 0;
  let refundRef = dep?.refundRef ?? null;

  if (dep && owed > 0) {
    const payment = b.payments[0];
    if (!payment) return fail("We cannot find the deposit payment to refund. Please contact support.");
    await db.auditLog.create({ data: { actorId: admin.id, action: "refund.requested", entity: "Booking", entityId: b.id, after: { amountPaise: owed, provider: getPaymentProvider().name } } });
    try {
      const r = await getPaymentProvider().refund({ providerPaymentId: payment.providerPaymentId ?? `unlinked-${payment.id}`, amountPaise: owed, idempotencyKey: `dep-${b.code}`, notes: { booking: b.code } });
      refundRef = r.id;
    } catch (e) {
      await db.auditLog.create({ data: { actorId: admin.id, action: "refund.failed", entity: "Booking", entityId: b.id, after: { amountPaise: owed } } });
      await notify(db, { userId: admin.id, type: "REFUND_PENDING", payload: { bookingId: b.id, code: b.code, amountPaise: owed } });
      return fail(e instanceof PaymentProviderError ? `The refund of ${formatInr(owed)} could not be sent yet: ${e.message} It is saved, so you can retry.` : `The refund of ${formatInr(owed)} could not be sent yet. It is saved, so you can retry.`);
    }
  }

  try {
    await db.$transaction(async (tx) => {
      if (dep && owed > 0) await tx.deposit.update({ where: { bookingId: b.id }, data: { refundedPaise: { increment: owed }, refundRef } });
      await tx.auditLog.create({ data: { actorId: admin.id, action: "refund.sent", entity: "Booking", entityId: b.id, after: { amountPaise: owed, refundRef } } });
      const fresh = await tx.booking.findUniqueOrThrow({ where: { id: b.id } });
      if (fresh.status === "INSPECTED") await applyTransition(tx, fresh as never, "SETTLE", actorOf(admin), { depositRefundedPaise: owed });
      await notify(tx, { userId: b.creatorId, type: "DEPOSIT_RELEASED", payload: { bookingId: b.id, code: b.code, houseName: b.house.name, href: b.briefId ? `/shoots/${b.briefId}` : "/shoots", refundedPaise: (dep?.refundedPaise ?? 0) + owed, deductedPaise: dep?.deductedPaise ?? 0 } });
    });
  } catch (e) {
    if (e instanceof TransitionError) return fail(e.message);
    throw e;
  }
  return { ok: true, refundedPaise: owed };
}

// ───────────────────────── Inspection and release ─────────────────────────

export async function releaseDeposit(admin: SessionUser, bookingId: string): Promise<Result<{ refundedPaise: number }>> {
  if (!isAdmin(admin)) return fail("You do not have access to do that.");
  try {
    const step1 = await db.$transaction(async (tx) => {
      const b = await tx.booking.findFirst({ where: { id: bookingId, houseId: admin.houseId! }, include: { deposit: true, concern: true, items: { where: { lineStatus: "APPROVED" }, include: { handovers: { where: { type: "RETURN" } } } } } });
      if (!b) return fail("We could not find that booking.");
      if (b.status !== "RETURNED_PENDING_INSPECTION") return fail("This booking is not waiting for inspection.");
      if (b.concern) return fail("A concern has been raised for this booking, so settle that first.");
      const damaged = b.items.filter((l) => l.handovers.some((h) => h.condition === "DAMAGED"));
      if (damaged.length > 0) return fail("Some items came back marked as damaged. Raise a concern, or contact the renter, before releasing the deposit.");
      if (b.items.some((l) => l.handovers.length === 0)) return fail("Not every item has been scanned back in yet.");
      if (b.deposit) await tx.deposit.update({ where: { bookingId: b.id }, data: { status: settledDepositStatus(b.deposit.heldPaise, 0), deductedPaise: 0, settledAt: new Date() } });
      await applyTransition(tx, b as never, "INSPECT", actorOf(admin), { outcome: "clean" });
      return { ok: true as const };
    });
    if (!step1.ok) return step1;
  } catch (e) {
    if (e instanceof TransitionError) return fail(e.message);
    throw e;
  }
  return refundRemainder(admin, bookingId);
}

/** Picks a failed refund up again. Only valid once the deposit has been settled and the booking is waiting on the refund. */
export async function retryRefund(admin: SessionUser, bookingId: string): Promise<Result<{ refundedPaise: number }>> {
  if (!isAdmin(admin)) return fail("You do not have access to do that.");
  const b = await db.booking.findFirst({ where: { id: bookingId, houseId: admin.houseId! }, include: { deposit: true } });
  if (!b) return fail("We could not find that booking.");
  if (b.status !== "INSPECTED" || !b.deposit || b.deposit.status === "HELD") return fail("There is no refund waiting on this booking.");
  return refundRemainder(admin, bookingId);
}

// ───────────────────────── Damage concerns ─────────────────────────

export async function raiseConcern(admin: SessionUser, bookingId: string, lines: ConcernLine[]): Promise<Result> {
  if (!isAdmin(admin)) return fail("You do not have access to do that.");
  return db.$transaction(async (tx) => {
    const b = await tx.booking.findFirst({ where: { id: bookingId, houseId: admin.houseId! }, include: { house: { select: { name: true } }, deposit: true, concern: true, items: { where: { lineStatus: "APPROVED" }, include: { item: true, handovers: { where: { type: "RETURN" } } } } } });
    if (!b) return fail("We could not find that booking.");
    if (b.status !== "RETURNED_PENDING_INSPECTION") return fail("This booking is not waiting for inspection.");
    if (b.concern) return fail("A concern has already been raised for this booking.");
    if (!b.deposit) return fail("There is no deposit held for this booking.");

    const damaged = b.items.filter((l) => l.handovers.some((h) => h.condition === "DAMAGED"));
    const checked = validateConcern(lines, { heldPaise: b.deposit.heldPaise, damagedItemIds: damaged.map((l) => l.itemId) });
    if (!checked.ok) return fail(checked.message);

    // Evidence is either a photo staff took at return, or one uploaded for this concern. Nothing else.
    const returnPhotos = new Map(damaged.map((l) => [l.itemId, new Set(l.handovers.flatMap((h) => h.photoPaths))]));
    const concernPrefix = `houses/${b.houseId}/bookings/${b.id}/concern/`;
    for (const l of lines) if (l.evidencePaths.some((p) => !p.startsWith(concernPrefix) && !returnPhotos.get(l.itemId)?.has(p))) return fail("One of those photos does not belong to this booking.");

    await tx.damageConcern.create({ data: { bookingId: b.id, lines: lines.map((l) => ({ itemId: l.itemId, description: l.description.trim(), amountPaise: l.amountPaise, evidencePaths: l.evidencePaths })) as Prisma.InputJsonArray, raisedBy: admin.id } });
    await tx.auditLog.create({ data: { actorId: admin.id, action: "concern.raised", entity: "Booking", entityId: b.id, after: { items: lines.length, totalPaise: totalPaise(lines) } } });
    await notify(tx, { userId: b.creatorId, type: "CONCERN_RAISED", payload: { bookingId: b.id, code: b.code, houseName: b.house.name, href: b.briefId ? `/shoots/${b.briefId}` : "/shoots", items: lines.map((l) => damaged.find((d) => d.itemId === l.itemId)?.item.name ?? "Item"), totalPaise: totalPaise(lines) } });
    return { ok: true as const };
  });
}

/** The creator answers once. The first answer wins; a second attempt is refused. */
export async function respondToConcern(user: SessionUser, bookingId: string, r: { text: string; photoPaths: string[] }): Promise<Result> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const checked = validateResponse(r);
  if (!checked.ok) return fail(checked.message);
  const b = await db.booking.findFirst({ where: { id: bookingId, creatorId: user.id }, include: { concern: true } });
  if (!b?.concern) return fail("We could not find a concern on that booking.");
  if (!canRespond(b.concern.status)) return fail(b.concern.status === "SETTLED" ? "This concern has already been settled." : "You have already responded to this concern.");
  const prefix = `houses/${b.houseId}/bookings/${b.id}/response/`;
  if (new Set(r.photoPaths).size !== r.photoPaths.length || r.photoPaths.some((p) => !p.startsWith(prefix))) return fail("One of those photos does not belong to this concern.");

  return db.$transaction(async (tx) => {
    // Only an OPEN concern moves on, so two quick submissions cannot both succeed.
    const u = await tx.damageConcern.updateMany({ where: { bookingId: b.id, status: "OPEN" }, data: { status: "CREATOR_RESPONDED", creatorResponse: { text: r.text.trim(), photoPaths: r.photoPaths, respondedAt: new Date().toISOString() } } });
    if (u.count !== 1) return fail("You have already responded to this concern.");
    await tx.auditLog.create({ data: { actorId: user.id, action: "concern.responded", entity: "Booking", entityId: b.id, after: { photos: r.photoPaths.length } } });
    const admins = await tx.user.findMany({ where: { role: "HOUSE_ADMIN", houseId: b.houseId }, select: { id: true } });
    await notifyMany(tx, admins.map((a) => a.id), "CONCERN_RESPONDED", { bookingId: b.id, code: b.code });
    return { ok: true as const };
  });
}

/** The admin settles: the deduction is applied to the deposit, the passport records it, and the remainder goes back. */
export async function settleConcern(admin: SessionUser, bookingId: string, finals: { itemId: string; amountPaise: number }[]): Promise<Result<{ deductedPaise: number; refundedPaise: number }>> {
  if (!isAdmin(admin)) return fail("You do not have access to do that.");
  let deducted = 0;
  try {
    const step1 = await db.$transaction(async (tx) => {
      const b = await tx.booking.findFirst({ where: { id: bookingId, houseId: admin.houseId! }, include: { house: { select: { name: true } }, deposit: true, concern: true, items: { include: { item: true } } } });
      if (!b?.concern) return fail("We could not find a concern on that booking.");
      if (!canSettle(b.concern.status)) return fail("This concern has already been settled.");
      if (!b.deposit) return fail("There is no deposit held for this booking.");
      const original = b.concern.lines as unknown as ConcernLine[];
      const v = validateSettlement(original, finals);
      if (!v.ok) return fail(v.message);
      deducted = v.totalPaise ?? 0;

      const claimed = await tx.damageConcern.updateMany({ where: { bookingId: b.id, status: { in: ["OPEN", "CREATOR_RESPONDED"] } }, data: { status: "SETTLED", settledAt: new Date(), finalLines: finals as unknown as Prisma.InputJsonArray } });
      if (claimed.count !== 1) return fail("This concern has already been settled.");
      await tx.deposit.update({ where: { bookingId: b.id }, data: { deductedPaise: deducted, status: settledDepositStatus(b.deposit.heldPaise, deducted), settledAt: new Date() } });
      for (const o of original) {
        const f = finals.find((x) => x.itemId === o.itemId)!;
        await tx.passportEntry.create({ data: { itemId: o.itemId, bookingId: b.id, kind: "DEFECT", payload: { bookingCode: b.code, description: o.description, raisedPaise: o.amountPaise, deductedPaise: f.amountPaise, evidencePaths: o.evidencePaths, at: new Date().toISOString() } } });
      }
      await applyTransition(tx, b as never, "INSPECT", actorOf(admin), { outcome: "concern", deductedPaise: deducted });
      await tx.auditLog.create({ data: { actorId: admin.id, action: "concern.settled", entity: "Booking", entityId: b.id, after: { deductedPaise: deducted } } });
      await notify(tx, { userId: b.creatorId, type: "CONCERN_SETTLED", payload: { bookingId: b.id, code: b.code, houseName: b.house.name, href: b.briefId ? `/shoots/${b.briefId}` : "/shoots", deductedPaise: deducted, refundPaise: b.deposit.heldPaise - deducted } });
      return { ok: true as const };
    });
    if (!step1.ok) return step1;
  } catch (e) {
    if (e instanceof TransitionError) return fail(e.message);
    throw e;
  }
  const refund = await refundRemainder(admin, bookingId);
  return refund.ok ? { ok: true, deductedPaise: deducted, refundedPaise: refund.refundedPaise } : refund;
}
