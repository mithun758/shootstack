import "server-only";
import { randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "./client";
import { emit } from "@/lib/services/emit";
import { announce } from "@/lib/services/live";
import { scope } from "@/lib/events";
import { evaluatePickScan, handoverReadiness, isOnSlotGrid, newPickupCode, pickupSlots, sectionOf, substitutionDiff, canMoveSubstitution, whenYouScan, SLOT_CAPACITY, JOB_LABEL, type JobStatus, type JobType, type PickCode, type Section } from "@/lib/domain/jobs";
import { itemInfo } from "./gear-info";
import { resolveGear } from "./gear-images";
import { rentalDays } from "@/lib/domain/pricing";
import { IST, istDayStart } from "@/lib/domain/time";
import type { ResolvedImage } from "@/lib/gear-image";
import type { SessionUser } from "@/lib/auth/session";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof db;
export type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });
const staff = (u: SessionUser) => (u.role === "WAREHOUSE" || u.role === "HOUSE_ADMIN") && !!u.houseId; // an admin may do the warehouse's work too
const normalise = (raw: string) => raw.trim().toUpperCase();

// ───────────────────────── Making jobs from an order's state ─────────────────────────
const H = 3_600_000;

/**
 * Brings an order's jobs in line with where it is. Safe to run any number of times: a job is made once per order and type,
 * and finished when the order has moved past it. Called when an order changes state and when the Tasks screen opens.
 */
export async function syncJobs(tx: Db, bookingId: string): Promise<void> {
  const b = await tx.booking.findUnique({ where: { id: bookingId }, include: { jobs: true } });
  if (!b) return;
  const now = new Date();
  const make = (type: JobType, dueAt: Date, status: JobStatus) => tx.job.createMany({ data: [{ houseId: b.houseId, bookingId: b.id, type, dueAt, status }], skipDuplicates: true });
  const finish = (types: JobType[]) => tx.job.updateMany({ where: { bookingId: b.id, type: { in: types }, status: { not: "DONE" } }, data: { status: "DONE", doneAt: now } });
  const pickupAt = b.pickupAt ?? now;

  if (b.status === "FUNDED") {
    await make("PICK", new Date(Math.min(pickupAt.getTime() - 2 * H, now.getTime() + 24 * H)), "OPEN");
    if (b.packedAt) {
      const ready = handoverReadiness(b).ready;
      await make("HANDOVER", b.pickupSlot ?? pickupAt, ready ? "OPEN" : "WAITING");
      await tx.job.updateMany({ where: { bookingId: b.id, type: "HANDOVER", status: { in: ["WAITING", "OPEN"] } }, data: { status: ready ? "OPEN" : "WAITING", dueAt: b.pickupSlot ?? pickupAt } });
    }
  } else if (b.status === "PICKED_UP") {
    await finish(["PICK", "HANDOVER"]);
    await make("RETURN", b.returnAt ?? new Date(now.getTime() + 24 * H), "OPEN");
  } else if (b.status === "RETURNED_PENDING_INSPECTION") {
    await finish(["PICK", "HANDOVER", "RETURN"]);
    await make("INSPECTION", now, "OPEN");
  } else if (["INSPECTED", "SETTLED", "CANCELLED", "REJECTED"].includes(b.status)) {
    await finish(["PICK", "HANDOVER", "RETURN", "INSPECTION"]);
  }
}

/** For the Tasks screen: every order of this house that is in the warehouse's hands gets its jobs. */
export async function syncHouseJobs(houseId: string) {
  const live = await db.booking.findMany({ where: { houseId, status: { in: ["FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION"] } }, select: { id: true } });
  for (const b of live) await syncJobs(db, b.id);
}

// ───────────────────────── The Tasks list ─────────────────────────
export interface Thumb { name: string; category: string; image: ResolvedImage | null }
export interface JobCard {
  id: string; type: JobType; typeLabel: string; status: JobStatus; section: Section; dueAt: string; code: string; renter: string;
  thumbs: Thumb[]; more: number; progress: { done: number; total: number } | null;
  claim: "MINE" | "OTHER" | "NONE"; claimedByName: string | null; waiting: string | null; href: string;
}

const lineWhere = { lineStatus: "APPROVED" as const };

export async function listJobs(user: SessionUser, now = new Date()): Promise<JobCard[]> {
  if (!staff(user)) return [];
  await syncHouseJobs(user.houseId!);
  const dayStart = istDayStart(IST.dateKey(now));
  const jobs = await db.job.findMany({
    where: { houseId: user.houseId!, OR: [{ bookingId: { not: null } }, { itemId: { not: null } }], AND: [{ OR: [{ status: { not: "DONE" } }, { doneAt: { gte: dayStart } }] }] }, orderBy: { dueAt: "asc" },
    include: { booking: { include: { creator: { select: { name: true } }, items: { where: lineWhere, include: { item: { select: { id: true, name: true, category: true, modelKey: true } } }, orderBy: { item: { name: "asc" } } } } }, scans: { select: { bookingItemId: true } } },
  });
  const claimers = await db.user.findMany({ where: { id: { in: jobs.map((j) => j.claimedBy).filter((x): x is string => !!x) } }, select: { id: true, phone: true } });
  const allItems = jobs.flatMap((j) => (j.booking?.items ?? []).slice(0, 4).map((l) => ({ id: l.item.id, name: l.item.name, category: l.item.category, modelKey: l.item.modelKey })));
  const imgs = await resolveGear(allItems);
  const handovers = await db.handover.findMany({ where: { bookingItem: { bookingId: { in: jobs.map((j) => j.bookingId).filter((x): x is string => !!x) } } }, select: { type: true, bookingItem: { select: { bookingId: true } } } });
  const hv = (bid: string, type: "PICKUP" | "RETURN") => handovers.filter((h) => h.type === type && h.bookingItem.bookingId === bid).length;
  return jobs.map((j) => {
    const b = j.booking, lines = b?.items ?? [];
    const total = lines.length;
    const done = j.type === "PICK" ? j.scans.length : j.type === "HANDOVER" ? hv(b?.id ?? "", "PICKUP") : j.type === "RETURN" ? hv(b?.id ?? "", "RETURN") : 0;
    const rd = j.type === "HANDOVER" && j.status === "WAITING" && b ? handoverReadiness(b) : null;
    const waiting = rd && !rd.ready ? rd.label : null;
    const status = j.status as JobStatus;
    return {
      id: j.id, type: j.type as JobType, typeLabel: JOB_LABEL[j.type as JobType], status, section: sectionOf({ status, dueAt: j.dueAt, doneAt: j.doneAt }, now), dueAt: j.dueAt.toISOString(),
      code: b?.code ?? "—", renter: b?.creator.name ?? "—",
      thumbs: lines.slice(0, 4).map((l) => ({ name: l.item.name, category: l.item.category, image: imgs[l.item.id]?.cover ?? null })), more: Math.max(0, lines.length - 4),
      progress: total && ["PICK", "HANDOVER", "RETURN"].includes(j.type) && (status === "IN_PROGRESS" || status === "BLOCKED" || done > 0) ? { done, total } : null,
      claim: !j.claimedBy ? "NONE" : j.claimedBy === user.id ? "MINE" : "OTHER", claimedByName: claimers.find((c) => c.id === j.claimedBy) ? "a teammate" : null, waiting,
      href: `/w/jobs/${j.id}`,
    };
  });
}

export async function claimJob(user: SessionUser, jobId: string): Promise<Result> {
  if (!staff(user)) return fail("You do not have access to do that.");
  const r = await db.job.updateMany({ where: { id: jobId, houseId: user.houseId!, status: { in: ["OPEN", "CLAIMED"] }, OR: [{ claimedBy: null }, { claimedBy: user.id }] }, data: { claimedBy: user.id, claimedAt: new Date(), status: "CLAIMED" } });
  if (r.count !== 1) return fail("Someone else has this job, or it is not ready yet.");
  await db.jobEvent.create({ data: { jobId, actorId: user.id, kind: "CLAIM", payload: {} } });
  await announce(db, [scope.house(user.houseId!)]);
  return { ok: true };
}

// ───────────────────────── The job brief ─────────────────────────
export interface BriefLine {
  lineId: string; itemId: string; name: string; category: string; modelKey: string | null; image: ResolvedImage | null; bin: string | null; components: string[];
  quirk: string | null; picked: boolean; pickedAt: string | null; substitution: { id: string; status: string; toName: string } | null;
}
export interface JobBriefDto {
  id: string; type: JobType; typeLabel: string; status: JobStatus; dueAt: string; claim: "MINE" | "OTHER" | "NONE"; code: string; renter: string; kyc: string;
  pickupAt: string | null; pickupSlot: string | null; pickupLocation: string; lines: BriefLine[]; whenYouScan: string[]; waiting: string | null; blocked: { note: string } | null;
  progress: { done: number; total: number }; scanHref: string;
}

async function ownJob(user: SessionUser, jobId: string, d: Db = db) {
  if (!staff(user)) return null;
  return d.job.findFirst({ where: { id: jobId, houseId: user.houseId! } }); // the house is in the query: another house's job is not found
}

export async function jobBrief(user: SessionUser, jobId: string): Promise<JobBriefDto | null> {
  const job = await ownJob(user, jobId);
  if (!job?.bookingId) return null;
  const b = await db.booking.findFirst({ where: { id: job.bookingId }, include: { creator: { select: { name: true, kycStatus: true } }, house: { select: { pickupLocation: true } }, items: { where: lineWhere, include: { item: true }, orderBy: { item: { name: "asc" } } } } });
  if (!b) return null;
  const [scans, subs, info, imgs, blocked] = await Promise.all([
    db.pickScan.findMany({ where: { jobId } }),
    db.substitution.findMany({ where: { bookingItemId: { in: b.items.map((l) => l.id) }, status: { in: ["PROPOSED", "APPROVED"] } } }),
    itemInfo(b.items.map((l) => l.itemId)),
    resolveGear(b.items.map((l) => ({ id: l.itemId, name: l.item.name, category: l.item.category, modelKey: l.item.modelKey }))),
    job.status === "BLOCKED" ? db.jobEvent.findFirst({ where: { jobId, kind: "EXCEPTION" }, orderBy: { at: "desc" } }) : null,
  ]);
  const toNames = subs.length ? new Map((await db.item.findMany({ where: { id: { in: subs.map((s) => s.toItemId) } }, select: { id: true, name: true } })).map((i) => [i.id, i.name])) : new Map<string, string>();
  const handed = job.type === "HANDOVER" || job.type === "RETURN" ? await db.handover.findMany({ where: { type: job.type === "HANDOVER" ? "PICKUP" : "RETURN", bookingItem: { bookingId: b.id } }, select: { bookingItemId: true, scannedAt: true } }) : [];
  const lines: BriefLine[] = b.items.map((l) => {
    const sc = scans.find((s) => s.bookingItemId === l.id), hd = handed.find((h) => h.bookingItemId === l.id), sub = subs.find((s) => s.bookingItemId === l.id);
    return {
      lineId: l.id, itemId: l.itemId, name: l.item.name, category: l.item.category, modelKey: l.item.modelKey, image: imgs[l.itemId]?.cover ?? null, bin: l.item.bin, components: l.item.components,
      quirk: info[l.itemId]?.quirk ? `${info[l.itemId].quirk!.text} · ${IST.format(new Date(info[l.itemId].quirk!.at)).split(",")[0].toUpperCase()}` : null,
      picked: !!sc || !!hd, pickedAt: (sc?.scannedAt ?? hd?.scannedAt)?.toISOString() ?? null, substitution: sub ? { id: sub.id, status: sub.status, toName: toNames.get(sub.toItemId) ?? "another item" } : null,
    };
  });
  const done = lines.filter((l) => l.picked).length;
  const readiness = handoverReadiness(b);
  const type = job.type as JobType;
  return {
    id: job.id, type, typeLabel: JOB_LABEL[type], status: job.status as JobStatus, dueAt: job.dueAt.toISOString(), claim: !job.claimedBy ? "NONE" : job.claimedBy === user.id ? "MINE" : "OTHER",
    code: b.code, renter: b.creator.name, kyc: b.creator.kycStatus, pickupAt: b.pickupAt?.toISOString() ?? null, pickupSlot: b.pickupSlot?.toISOString() ?? null, pickupLocation: b.house.pickupLocation,
    lines, whenYouScan: whenYouScan(type, { renter: b.creator.name, count: lines.length }), waiting: type === "HANDOVER" && !readiness.ready ? readiness.label : null,
    blocked: blocked ? { note: String((blocked.payload as { text?: string }).text ?? "A problem was reported") } : null, progress: { done, total: lines.length },
    scanHref: type === "PICK" ? `/w/jobs/${job.id}/scan` : `/scan?booking=${b.id}&phase=${type === "RETURN" ? "RETURN" : "PICKUP"}`,
  };
}

// ───────────────────────── Scanning a pick ─────────────────────────
export interface ScanItemDto { name: string; category: string; image: ResolvedImage | null; bin: string | null }
export type PickOutcome =
  | { ok: true; lineId: string; item: ScanItemDto; at: string; done: number; total: number; completed: boolean; next: ScanItemDto | null; substituted?: boolean }
  | { ok: false; code: PickCode; message: string; item: ScanItemDto | null; sameModelLineId?: string; canPropose?: boolean; lineId?: string };

async function itemDto(id: string): Promise<ScanItemDto | null> {
  const it = await db.item.findUnique({ where: { id }, select: { id: true, name: true, category: true, modelKey: true, bin: true } });
  if (!it) return null;
  const g = await resolveGear([{ id: it.id, name: it.name, category: it.category, modelKey: it.modelKey }]);
  return { name: it.name, category: it.category, image: g[it.id]?.cover ?? null, bin: it.bin };
}

async function pickContext(user: SessionUser, jobId: string, code: string) {
  const job = await db.job.findFirst({ where: { id: jobId, houseId: user.houseId!, type: "PICK" }, include: { booking: { include: { creator: { select: { name: true } }, items: { where: lineWhere, include: { item: true } } } } } });
  if (!job?.booking) return null;
  const b = job.booking;
  const [item, scans, subs] = await Promise.all([
    code ? db.item.findUnique({ where: { qrCode: normalise(code) } }) : null,
    db.pickScan.findMany({ where: { jobId } }),
    db.substitution.findMany({ where: { bookingItemId: { in: b.items.map((l) => l.id) }, status: { in: ["PROPOSED", "APPROVED"] } } }),
  ]);
  let elsewhere: { code: string; pickupAt: Date | null } | null = null;
  if (item && !b.items.some((l) => l.itemId === item.id)) {
    const other = await db.bookingItem.findFirst({ where: { itemId: item.id, lineStatus: "APPROVED", booking: { id: { not: b.id }, houseId: user.houseId!, status: { in: ["APPROVED", "FUNDED"] } } }, include: { booking: { select: { code: true, pickupAt: true } } } });
    if (other) elsewhere = { code: other.booking.code, pickupAt: other.booking.pickupAt };
  }
  const ctx = {
    jobStatus: job.status, orderStatus: b.status, staffHouseId: user.houseId!, orderCode: b.code, renter: b.creator.name,
    item: item ? { id: item.id, name: item.name, status: item.status, houseId: item.houseId, modelKey: item.modelKey } : null,
    lines: b.items.map((l) => ({ id: l.id, itemId: l.itemId, name: l.item.name, modelKey: l.item.modelKey, picked: scans.some((s) => s.bookingItemId === l.id), substitutionOpen: subs.some((s) => s.bookingItemId === l.id) })),
    elsewhere,
  };
  return { job, booking: b, item, ctx, scans };
}

export async function scanPick(user: SessionUser, args: { jobId: string; code: string }): Promise<PickOutcome | { ok: false; code: "ORDER_CLOSED"; message: string; item: null }> {
  if (!staff(user)) return { ok: false, code: "ORDER_CLOSED", message: "You do not have access to do that.", item: null };
  const c = await pickContext(user, args.jobId, args.code);
  if (!c) return { ok: false, code: "ORDER_CLOSED", message: "We could not find that job in your house.", item: null };
  const v = evaluatePickScan(c.ctx);
  if (!v.ok) return { ...v, item: c.item ? await itemDto(c.item.id) : null };
  return commitPick(user, c, v.lineId);
}

async function commitPick(user: SessionUser, c: NonNullable<Awaited<ReturnType<typeof pickContext>>>, lineId: string): Promise<PickOutcome> {
  const b = c.booking, item = c.item!;
  const total = b.items.length;
  try {
    const r = await db.$transaction(async (tx) => {
      const at = new Date();
      await tx.pickScan.create({ data: { jobId: c.job.id, bookingItemId: lineId, itemId: item.id, scannedBy: user.id, bin: item.bin } }); // unique per line: a double scan is refused here too
      await tx.job.update({ where: { id: c.job.id }, data: { status: "IN_PROGRESS", claimedBy: c.job.claimedBy ?? user.id, claimedAt: c.job.claimedAt ?? at } });
      const done = await tx.pickScan.count({ where: { jobId: c.job.id } });
      const ev = { bookingId: b.id, code: b.code, briefId: b.briefId, renterId: b.creatorId, renterName: b.creator.name, houseId: b.houseId, itemName: item.name };
      await tx.jobEvent.create({ data: { jobId: c.job.id, actorId: user.id, kind: "SCAN", payload: { item: item.name, bin: item.bin, done, total } } });
      await emit(tx, "pick.scanned", ev, { done, total, itemName: item.name });
      await tx.jobEvent.create({ data: { jobId: c.job.id, actorId: null, kind: "NOTIFY", payload: { what: `Packing · ${done} / ${total}` } } });
      const completed = done >= total;
      if (completed) {
        await tx.job.update({ where: { id: c.job.id }, data: { status: "DONE", doneAt: at } });
        await tx.booking.update({ where: { id: b.id }, data: { packedAt: at } });
        await tx.jobEvent.create({ data: { jobId: c.job.id, actorId: user.id, kind: "DONE", payload: { total } } });
        await emit(tx, "order.ready", ev, { items: b.items.map((l) => l.item.name), pickupLocation: (await tx.rentalHouse.findUnique({ where: { id: b.houseId }, select: { pickupLocation: true } }))?.pickupLocation });
        await tx.jobEvent.create({ data: { jobId: c.job.id, actorId: null, kind: "NOTIFY", payload: { what: "Order ready · asked to choose a pickup slot" } } });
        await syncJobs(tx, b.id);
      }
      return { done, completed, at };
    });
    const remaining = b.items.filter((l) => l.itemId !== item.id && !c.scans.some((s) => s.bookingItemId === l.id));
    const nextId = remaining.sort((x, y) => (x.item.bin ?? "~").localeCompare(y.item.bin ?? "~") || x.item.name.localeCompare(y.item.name))[0]?.itemId;
    return { ok: true, lineId, item: (await itemDto(item.id))!, at: r.at.toISOString(), done: r.done, total, completed: r.completed, next: !r.completed && nextId ? await itemDto(nextId) : null };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: false, code: "ALREADY_SCANNED", message: `${item.name} is already scanned for this order.`, item: await itemDto(item.id) };
    throw e;
  }
}

/** A free unit of the same model stands in for the one the order named. Done on the spot, and written to the job's history. */
export async function swapSameModel(user: SessionUser, args: { jobId: string; code: string; lineId: string }): Promise<PickOutcome | { ok: false; code: "ORDER_CLOSED"; message: string; item: null }> {
  if (!staff(user)) return { ok: false, code: "ORDER_CLOSED", message: "You do not have access to do that.", item: null };
  const c = await pickContext(user, args.jobId, args.code);
  const v = c && evaluatePickScan(c.ctx);
  if (!c || !c.item || !v || v.ok || v.sameModelLineId !== args.lineId) return { ok: false, code: "ORDER_CLOSED", message: "That unit cannot stand in for this item.", item: null };
  const line = c.booking.items.find((l) => l.id === args.lineId)!;
  const b = c.booking;
  try {
    await db.$transaction(async (tx) => {
      if (c.item!.status !== "AVAILABLE") throw new Error("That unit is not available.");
      // Move the reservation to the new unit; the database refuses if someone else holds it.
      const moved = await tx.$executeRaw`UPDATE "ItemReservation" SET "itemId" = ${c.item!.id}::uuid WHERE "bookingId" = ${b.id}::uuid AND "itemId" = ${line.itemId}::uuid`;
      if (moved !== 1) throw new Error("This order has no reservation to move.");
      await tx.bookingItem.update({ where: { id: line.id }, data: { itemId: c.item!.id, dayRatePaise: c.item!.dayRateInrPaise } });
      await tx.jobEvent.create({ data: { jobId: c.job.id, actorId: user.id, kind: "SUBSTITUTION", payload: { silent: true, from: line.item.name, fromSerial: line.item.serial, to: c.item!.name, toSerial: c.item!.serial } } });
    });
  } catch (e) {
    const m = (e as Error).message;
    return { ok: false, code: "NOT_IN_ORDER", message: /exclusion|overlap|conflict/i.test(m) ? "That unit is reserved for another order." : m, item: await itemDto(c.item.id) };
  }
  const again = await pickContext(user, args.jobId, args.code);
  const v2 = again && evaluatePickScan(again.ctx);
  if (!again || !v2?.ok) return { ok: false, code: "NOT_IN_ORDER", message: "Swapped, but the scan could not be recorded. Scan it again.", item: await itemDto(c.item.id) };
  const out = await commitPick(user, again, v2.lineId);
  return out.ok ? { ...out, substituted: true } : out;
}

/** A different model: the warehouse proposes, the house approves, the customer accepts. Nothing changes in the order until then. */
export async function proposeSubstitution(user: SessionUser, args: { jobId: string; code: string; lineId: string }): Promise<Result<{ id: string; toName: string }>> {
  if (!staff(user)) return fail("You do not have access to do that.");
  const c = await pickContext(user, args.jobId, args.code);
  if (!c || !c.item) return fail("We could not find that item.");
  const line = c.booking.items.find((l) => l.id === args.lineId);
  if (!line) return fail("Choose which item this replaces.");
  if (c.booking.items.some((l) => l.itemId === c.item!.id)) return fail("That item is already in the order.");
  if (c.item.houseId !== user.houseId || c.item.status !== "AVAILABLE") return fail("That unit is not available to offer.");
  if (c.ctx.lines.find((l) => l.id === line.id)?.picked) return fail("That item has already been picked.");
  if (await db.substitution.findFirst({ where: { bookingItemId: line.id, status: { in: ["PROPOSED", "APPROVED"] } } })) return fail("This item already has a change waiting.");
  const b = c.booking, days = b.pickupAt && b.returnAt ? rentalDays(b.pickupAt, b.returnAt) : 1;
  const depositOf = (i: { depositRuleType: string; depositRuleAmount: number; valueInrPaise: number }) => (i.depositRuleType === "FIXED" ? i.depositRuleAmount : Math.round((i.valueInrPaise * i.depositRuleAmount) / 100));
  const diff = substitutionDiff({ dayRatePaise: line.dayRatePaise, depositPaise: line.depositPaise }, { dayRatePaise: c.item.dayRateInrPaise, depositPaise: depositOf(c.item) }, days);
  const toName = c.item.name;
  return db.$transaction(async (tx) => {
    const s = await tx.substitution.create({ data: { bookingItemId: line.id, fromItemId: line.itemId, toItemId: c.item!.id, proposedBy: user.id, ...diff } });
    await tx.jobEvent.create({ data: { jobId: c.job.id, actorId: user.id, kind: "SUBSTITUTION", payload: { substitutionId: s.id, from: line.item.name, to: toName, ...diff } } });
    await emit(tx, "substitution.proposed", { bookingId: b.id, code: b.code, briefId: b.briefId, renterId: b.creatorId, renterName: b.creator.name, houseId: b.houseId }, { fromName: line.item.name, toName });
    return { ok: true as const, id: s.id, toName };
  });
}

// ───────────────────────── Problems ─────────────────────────
import { PROBLEM_LABEL, type ProblemKind } from "./problem-labels";
export { PROBLEM_LABEL, type ProblemKind };

/** A problem blocks the job and tells the house, so nothing is packed around it. */
export async function reportProblem(user: SessionUser, args: { jobId: string; lineId?: string; kind: ProblemKind; note: string }): Promise<Result> {
  const job = await ownJob(user, args.jobId);
  if (!job?.bookingId) return fail("We could not find that job.");
  if (job.status === "DONE") return fail("That job is finished.");
  const b = await db.booking.findFirst({ where: { id: job.bookingId }, include: { creator: { select: { name: true } }, items: { include: { item: { select: { name: true } } } } } });
  if (!b) return fail("We could not find that order.");
  const line = args.lineId ? b.items.find((l) => l.id === args.lineId) : undefined;
  const text = `${PROBLEM_LABEL[args.kind]}${args.note.trim() ? `: ${args.note.trim().slice(0, 300)}` : ""}`;
  await db.$transaction(async (tx) => {
    await tx.job.update({ where: { id: job.id }, data: { status: "BLOCKED" } });
    await tx.jobEvent.create({ data: { jobId: job.id, actorId: user.id, kind: "EXCEPTION", payload: { kind: args.kind, text, item: line?.item.name ?? null, lineId: line?.id ?? null } } });
    await emit(tx, "job.problem", { bookingId: b.id, code: b.code, briefId: b.briefId, renterId: b.creatorId, renterName: b.creator.name, houseId: b.houseId, itemName: line?.item.name }, { text });
  });
  return { ok: true };
}

export async function resolveProblem(user: SessionUser, jobId: string, note: string): Promise<Result> {
  if (user.role !== "HOUSE_ADMIN" || !user.houseId) return fail("You do not have access to do that.");
  const job = await db.job.findFirst({ where: { id: jobId, houseId: user.houseId, status: "BLOCKED" } });
  if (!job) return fail("That job is not blocked.");
  await db.$transaction(async (tx) => {
    const scans = await tx.pickScan.count({ where: { jobId } });
    await tx.job.update({ where: { id: jobId }, data: { status: scans > 0 ? "IN_PROGRESS" : job.claimedBy ? "CLAIMED" : "OPEN" } });
    await tx.jobEvent.create({ data: { jobId, actorId: user.id, kind: "EXCEPTION", payload: { resolved: true, text: note.trim().slice(0, 300) || "Resolved by the house" } } });
    await announce(tx, [scope.house(user.houseId!)]);
  });
  return { ok: true };
}

// ───────────────────────── Substitution decisions ─────────────────────────
export async function decideSubstitution(user: SessionUser, id: string, decision: "APPROVE" | "ACCEPT" | "DECLINE"): Promise<Result> {
  const s = await db.substitution.findUnique({ where: { id } });
  if (!s) return fail("We could not find that change.");
  const line = await db.bookingItem.findUnique({ where: { id: s.bookingItemId }, include: { booking: { include: { creator: { select: { name: true } } } }, item: { select: { name: true } } } });
  if (!line) return fail("We could not find that order.");
  const b = line.booking;
  const isAdmin = user.role === "HOUSE_ADMIN" && user.houseId === b.houseId, isOwner = user.role === "CREATOR" && user.id === b.creatorId; // ownership
  const to = decision === "APPROVE" ? "APPROVED" : decision === "ACCEPT" ? "ACCEPTED" : "DECLINED";
  if (decision === "APPROVE" && !isAdmin) return fail("Only the house can approve this change.");
  if (decision === "ACCEPT" && !isOwner) return fail("Only the customer can accept this change.");
  if (decision === "DECLINE" && !isAdmin && !isOwner) return fail("You do not have access to do that.");
  if (!canMoveSubstitution(s.status, to)) return fail("That change has already been answered.");
  if (b.status !== "FUNDED") return fail("This order is no longer being packed.");
  const toItem = await db.item.findUnique({ where: { id: s.toItemId } });
  const ctx = { bookingId: b.id, code: b.code, briefId: b.briefId, renterId: b.creatorId, renterName: b.creator.name, houseId: b.houseId };
  const names = { fromName: line.item.name, toName: toItem?.name ?? "another item", priceDiffPaise: s.priceDiffPaise, depositDiffPaise: s.depositDiffPaise };
  try {
    await db.$transaction(async (tx) => {
      const r = await tx.substitution.updateMany({ where: { id, status: s.status }, data: { status: to, decidedBy: isAdmin ? user.id : undefined, customerDecisionAt: isOwner ? new Date() : undefined } });
      if (r.count !== 1) throw new Error("That change has already been answered.");
      if (to === "ACCEPTED") {
        // The order now names the new unit. Its reservation moves with it; the difference in price is recorded on the line.
        const moved = await tx.$executeRaw`UPDATE "ItemReservation" SET "itemId" = ${s.toItemId}::uuid WHERE "bookingId" = ${b.id}::uuid AND "itemId" = ${s.fromItemId}::uuid`;
        if (moved !== 1) throw new Error("The reservation could not be moved.");
        await tx.bookingItem.update({ where: { id: line.id }, data: { itemId: s.toItemId, dayRatePaise: line.dayRatePaise + Math.round(s.priceDiffPaise / Math.max(1, b.pickupAt && b.returnAt ? rentalDays(b.pickupAt, b.returnAt) : 1)), depositPaise: line.depositPaise + s.depositDiffPaise } });
        if (b.quotePaise !== null) await tx.booking.update({ where: { id: b.id }, data: { quotePaise: b.quotePaise + s.priceDiffPaise } });
        await emit(tx, "substitution.accepted", ctx, names);
      } else if (to === "APPROVED") await emit(tx, "substitution.approved", ctx, names);
      else await emit(tx, "substitution.declined", ctx, names);
      const job = await tx.job.findFirst({ where: { bookingId: b.id, type: "PICK" } });
      if (job) await tx.jobEvent.create({ data: { jobId: job.id, actorId: user.id, kind: "SUBSTITUTION", payload: { substitutionId: id, decision: to, ...names } } });
    });
  } catch (e) {
    return fail(/reserv|exclusion|overlap/i.test((e as Error).message) ? "That unit has just been booked by someone else." : (e as Error).message);
  }
  return { ok: true };
}

// ───────────────────────── The customer's pickup slot ─────────────────────────
export interface SlotOffer { dayKey: string; slots: string[]; closed: boolean }

/** Slots the customer can choose: the pickup day (or today, if that has passed), in 15-minute steps until the house closes. */
export async function slotOffer(user: SessionUser, bookingId: string, now = new Date()): Promise<SlotOffer | null> {
  const b = await db.booking.findFirst({ where: { id: bookingId, creatorId: user.id, status: "FUNDED" }, include: { house: { select: { opensAt: true, closesAt: true } } } }); // ownership in the query
  if (!b?.packedAt) return null;
  const today = IST.dateKey(now), pk = b.pickupAt ? IST.dateKey(b.pickupAt) : today;
  const dayKey = pk > today ? pk : today;
  const taken = (await db.booking.findMany({ where: { houseId: b.houseId, pickupSlot: { gte: istDayStart(dayKey), lt: new Date(istDayStart(dayKey).getTime() + 86_400_000) }, id: { not: b.id } }, select: { pickupSlot: true } })).map((x) => x.pickupSlot!);
  const slots = pickupSlots({ dayKey, opensAt: b.house.opensAt, closesAt: b.house.closesAt, now, taken });
  return { dayKey, slots: slots.map((s) => s.toISOString()), closed: slots.length === 0 };
}

export async function confirmPickupSlot(user: SessionUser, bookingId: string, slotIso: string): Promise<Result<{ code: string }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const at = new Date(slotIso);
  if (Number.isNaN(at.getTime())) return fail("Choose a time from the list.");
  const offer = await slotOffer(user, bookingId);
  if (!offer) return fail("This order is not ready for a slot yet.");
  if (!offer.slots.includes(at.toISOString())) return fail("That slot is no longer free. Choose another.");
  const b = await db.booking.findFirstOrThrow({ where: { id: bookingId, creatorId: user.id }, include: { creator: { select: { name: true } }, house: { select: { opensAt: true, closesAt: true } } } });
  if (!isOnSlotGrid(at, b.house.opensAt, b.house.closesAt)) return fail("Choose a time from the list.");
  return db.$transaction(async (tx) => {
    const full = await tx.booking.count({ where: { houseId: b.houseId, pickupSlot: at, id: { not: b.id } } });
    if (full >= SLOT_CAPACITY) return fail("That slot has just filled. Choose another.");
    let code = b.pickupCode;
    for (let n = 0; !code && n < 8; n++) { const c = newPickupCode((m) => randomInt(m)); if (!(await tx.booking.findUnique({ where: { pickupCode: c } }))) code = c; }
    if (!code) return fail("We could not make a pickup code. Try again.");
    await tx.booking.update({ where: { id: b.id }, data: { pickupSlot: at, pickupCode: code } });
    await emit(tx, "pickup.slot_chosen", { bookingId: b.id, code: b.code, briefId: b.briefId, renterId: b.creatorId, renterName: b.creator.name, houseId: b.houseId }, { slot: at.toISOString() });
    await syncJobs(tx, b.id);
    return { ok: true as const, code };
  });
}

// ───────────────────────── Finishing, and history ─────────────────────────
export interface JobSummaryDto {
  id: string; typeLabel: string; code: string; renter: string; scans: { name: string; at: string; bin: string | null }[]; exceptions: { text: string; at: string }[]; photos: number;
  notifiedAt: string | null; next: { id: string; typeLabel: string; code: string; renter: string; dueAt: string } | null;
}
export async function jobSummary(user: SessionUser, jobId: string): Promise<JobSummaryDto | null> {
  const job = await ownJob(user, jobId);
  if (!job) return null;
  const [b, events, next] = await Promise.all([
    job.bookingId ? db.booking.findUnique({ where: { id: job.bookingId }, include: { creator: { select: { name: true } } } }) : null,
    db.jobEvent.findMany({ where: { jobId }, orderBy: { at: "asc" } }),
    db.job.findFirst({ where: { houseId: user.houseId!, id: { not: jobId }, status: { in: ["OPEN", "CLAIMED", "IN_PROGRESS"] } }, orderBy: { dueAt: "asc" }, include: { booking: { select: { code: true, creator: { select: { name: true } } } } } }),
  ]);
  const p = (e: { payload: unknown }) => (e.payload ?? {}) as Record<string, unknown>;
  return {
    id: job.id, typeLabel: JOB_LABEL[job.type as JobType], code: b?.code ?? "—", renter: b?.creator.name ?? "—",
    scans: events.filter((e) => e.kind === "SCAN").map((e) => ({ name: String(p(e).item ?? ""), at: e.at.toISOString(), bin: (p(e).bin as string) ?? null })),
    exceptions: events.filter((e) => e.kind === "EXCEPTION" && !p(e).resolved).map((e) => ({ text: String(p(e).text ?? ""), at: e.at.toISOString() })),
    photos: events.filter((e) => e.kind === "PHOTO").length,
    notifiedAt: events.filter((e) => e.kind === "NOTIFY").at(-1)?.at.toISOString() ?? null,
    next: next ? { id: next.id, typeLabel: JOB_LABEL[next.type as JobType], code: next.booking?.code ?? "—", renter: next.booking?.creator.name ?? "—", dueAt: next.dueAt.toISOString() } : null,
  };
}

export interface HistoryDto { id: string; typeLabel: string; code: string; renter: string; doneAt: string; timeline: { at: string; text: string }[] }
export async function historyToday(user: SessionUser, now = new Date()): Promise<HistoryDto[]> {
  if (!staff(user)) return [];
  const jobs = await db.job.findMany({ where: { houseId: user.houseId!, status: "DONE", doneAt: { gte: istDayStart(IST.dateKey(now)) } }, orderBy: { doneAt: "desc" }, include: { booking: { select: { code: true, creator: { select: { name: true } } } }, events: { orderBy: { at: "asc" } } } });
  const line = (e: { kind: string; payload: unknown }) => { const p = (e.payload ?? {}) as Record<string, unknown>; switch (e.kind) {
    case "CLAIM": return "Claimed"; case "SCAN": return `Scanned ${p.item}${p.bin ? ` · bin ${p.bin}` : ""}`; case "PHOTO": return "Photo taken";
    case "EXCEPTION": return p.resolved ? `Problem resolved: ${p.text}` : `Problem: ${p.text}`; case "NOTIFY": return `Customer notified: ${p.what}`;
    case "SUBSTITUTION": return p.silent ? `Swapped ${p.from} for ${p.to}` : p.decision ? `Change ${String(p.decision).toLowerCase()}` : `Proposed ${p.to} for ${p.from}`; case "DONE": return "Job finished"; default: return e.kind; } };
  return jobs.map((j) => ({ id: j.id, typeLabel: JOB_LABEL[j.type as JobType], code: j.booking?.code ?? "—", renter: j.booking?.creator.name ?? "—", doneAt: j.doneAt!.toISOString(), timeline: j.events.map((e) => ({ at: e.at.toISOString(), text: line(e) })) }));
}

// ───────────────────────── The house's desk ─────────────────────────
export async function warehouseDesk(user: SessionUser) {
  if (user.role !== "HOUSE_ADMIN" || !user.houseId) return { blocked: [], proposals: [] };
  const blocked = await db.job.findMany({ where: { houseId: user.houseId, status: "BLOCKED" }, include: { booking: { select: { code: true, creator: { select: { name: true } } } }, events: { where: { kind: "EXCEPTION" }, orderBy: { at: "desc" }, take: 1 } } });
  const subs = await db.substitution.findMany({ where: { status: { in: ["PROPOSED", "APPROVED"] } }, orderBy: { createdAt: "asc" } });
  const lines = await db.bookingItem.findMany({ where: { id: { in: subs.map((s) => s.bookingItemId) }, booking: { houseId: user.houseId } }, include: { booking: { select: { code: true, creator: { select: { name: true } } } }, item: { select: { name: true } } } });
  const to = new Map((await db.item.findMany({ where: { id: { in: subs.map((s) => s.toItemId) } }, select: { id: true, name: true } })).map((i) => [i.id, i.name]));
  return {
    blocked: blocked.map((j) => ({ id: j.id, code: j.booking?.code ?? "—", renter: j.booking?.creator.name ?? "—", text: String(((j.events[0]?.payload ?? {}) as { text?: string }).text ?? "A problem was reported") })),
    proposals: subs.flatMap((s) => { const l = lines.find((x) => x.id === s.bookingItemId); return l ? [{ id: s.id, status: s.status, code: l.booking.code, renter: l.booking.creator.name, from: l.item.name, to: to.get(s.toItemId) ?? "another item", priceDiffPaise: s.priceDiffPaise, depositDiffPaise: s.depositDiffPaise }] : []; }),
  };
}
