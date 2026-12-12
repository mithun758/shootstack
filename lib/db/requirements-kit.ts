import "server-only";
import { randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./client";
import { listReservations } from "./reservations";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { bookingWindow } from "@/lib/domain/pricing";
import { bestHouse } from "@/lib/domain/auto-kit";
import { buildKit, type BuildResult } from "@/lib/domain/kit-build";
import { readBrief, resolveRequirements, type Entered, type FromBrief, type Resolved, type WantedItem } from "@/lib/domain/requirements";
import { IST } from "@/lib/domain/time";
import { modelKeyFor } from "@/lib/gear-catalogue";
import type { Extracted } from "@/lib/domain/brief-extract";
import type { SessionUser } from "@/lib/auth/session";

type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => "SS-" + Array.from({ length: 5 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

export interface StoredBuild { houseId: string; pickupNote: string; overCapPaise: number; fixes: BuildResult["fixes"]; missing: BuildResult["missing"] }
export interface StoredRequirements { resolved: Resolved; build: StoredBuild; typeLabel?: string }

type HouseRow = Prisma.RentalHouseGetPayload<{ include: { items: true } }>;

/** The first date each booked unit is free again, for the customer's dates (after the house's buffer). */
async function busyFor(houses: HouseRow[], dates: { pickup: string; return: string } | null): Promise<Record<string, string>> {
  if (!dates) return {};
  const w = bookingWindow(dates.pickup, dates.return, new Date(0)); // past dates are the customer's call to fix on the next step
  if (!w.ok) return {};
  const ids = houses.flatMap((h) => h.items.map((i) => i.id));
  const rows = await listReservations(db, { itemIds: ids, from: new Date(w.pickupAt.getTime() - 86_400_000), to: new Date(w.returnAt.getTime() + 8 * 3_600_000) });
  const out: Record<string, string> = {};
  for (const h of houses) {
    const buf = h.bufferHours * 3_600_000;
    for (const r of rows) {
      if (!h.items.some((i) => i.id === r.itemId)) continue;
      // Overlap test with the house's buffer, the same way the database does it.
      if (r.start.getTime() < w.returnAt.getTime() + buf && r.end.getTime() > w.pickupAt.getTime()) {
        const free = IST.dateKey(r.end);
        if (!out[r.itemId] || free > out[r.itemId]) out[r.itemId] = free;
      }
    }
  }
  return out;
}

const cityMatches = (h: HouseRow, city: string) => { const c = city.toLowerCase(); return h.city.toLowerCase() === c || h.address.toLowerCase().includes(c) || h.pickupLocation.toLowerCase().includes(c); };

/**
 * Plans a kit for the customer's requirements. Tries each house that fits the location and picks the one that covers the most.
 * Returns the resolved requirements (with origins) and the chosen house's build.
 */
export async function planKit(args: {
  entered: Entered; fromBrief: FromBrief; templateLines: { category: string; qty: number }[]; prefer?: (stock: HouseRow["items"]) => string[];
  houseId?: string; keep?: string[];
}) {
  const houses = await db.rentalHouse.findMany({ relationLoadStrategy: "join", orderBy: { name: "asc" }, include: { items: { where: { status: { not: "RETIRED" } } } } });
  const base = resolveRequirements(args.entered, args.fromBrief, { houseCity: houses[0]?.city ?? "Bengaluru", templateItems: [] });
  const city = base.city;
  let pool = args.houseId ? houses.filter((h) => h.id === args.houseId) : city.origin === "ASSUMED" ? houses : houses.filter((h) => cityMatches(h, city.value));
  if (pool.length === 0) pool = houses; // an area we do not serve yet: show what we have rather than nothing
  const busy = await busyFor(pool, base.dates.value);
  const options = pool.map((h) => {
    const templateItems: WantedItem[] = args.templateLines.map((l) => ({ category: l.category as WantedItem["category"], qty: l.qty }));
    const resolved = resolveRequirements(args.entered, args.fromBrief, { houseCity: h.city, templateItems });
    const wanted = resolved.items.value.map((w) => ({ ...w, must: resolved.items.origin !== "ASSUMED" }));
    const stock = h.items.map((i) => ({ id: i.id, name: i.name, category: i.category, modelKey: i.modelKey, status: i.status, dayRatePaise: i.dayRateInrPaise }));
    const build = buildKit({ wanted, stock, days: resolved.days.value, busy, capPaise: resolved.budgetPaise.value, prefer: args.prefer?.(h.items), keep: args.keep?.filter((id) => h.items.some((i) => i.id === id)) });
    const short = build.missing.reduce((n, m) => n + m.qty, 0) + build.lines.filter((l) => l.unavailable).length * 2;
    return { house: h, resolved, build, name: h.name, missing: short };
  }).filter((o) => o.build.lines.length > 0);
  const best = bestHouse(options);
  return best ? { ...best, busy } : null;
}

/** A brief (text, a file, entered requirements, or all three) goes in; a draft kit comes out. */
export async function createBriefFromRequirements(user: SessionUser, input: { text: string; filePath: string | null; entered: Entered; extracted: Pick<Extracted, "light"> & Partial<Extracted> }): Promise<Result<{ briefId: string; bookingId: string }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const e = input.extracted;
  const fromBrief: FromBrief = { ...readBrief(input.text), shootType: e.shootType ?? null, days: e.days ?? null, city: e.location ?? null };
  const shootType = input.entered.shootType || fromBrief.shootType || "custom";
  const template = shootType !== "custom" ? await db.kitTemplate.findUnique({ where: { shootType } }) : null;
  const lines = (template?.lines ?? []) as { category: string; qty: number }[];
  const plan = await planKit({
    entered: { ...input.entered, shootType: input.entered.shootType || null }, fromBrief, templateLines: lines,
    prefer: (stock) => (e.light === "Low light" ? stock.filter((i) => i.name.includes("A7S III")).map((i) => i.id) : []),
  });
  if (!plan) return fail("No rental house has gear free for that right now. Try again soon.");

  const dates = plan.resolved.dates.value;
  const win = dates ? bookingWindow(dates.pickup, dates.return, new Date(0)) : null;
  const stored: StoredRequirements = { resolved: plan.resolved, build: { houseId: plan.house.id, pickupNote: `Pick up at ${plan.house.pickupLocation}, ${plan.house.name}`, overCapPaise: plan.build.overCapPaise, fixes: plan.build.fixes, missing: plan.build.missing } };

  return db.$transaction(async (tx) => {
    const brief = await tx.brief.create({ data: { creatorId: user.id, shootType, notes: input.text || null, filePath: input.filePath, status: "KIT_SENT", entered: input.entered as Prisma.InputJsonObject, resolved: stored as unknown as Prisma.InputJsonObject } });
    const items = await tx.item.findMany({ where: { id: { in: plan.build.lines.map((l) => l.itemId) }, houseId: plan.house.id } });
    const byId = new Map(items.map((i) => [i.id, i]));
    const booking = await tx.booking.create({
      data: {
        code: newCode(), creatorId: user.id, houseId: plan.house.id, briefId: brief.id, status: "DRAFT",
        ...(win?.ok ? { pickupAt: win.pickupAt, returnAt: win.returnAt } : {}),
        items: { create: plan.build.lines.filter((l) => byId.has(l.itemId)).map((l) => { const i = byId.get(l.itemId)!; return { itemId: i.id, must: l.must, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) }; }) },
      },
    });
    await tx.auditLog.create({ data: { actorId: user.id, action: "kit.auto", entity: "Booking", entityId: booking.id, after: { briefId: brief.id, houseId: plan.house.id, items: items.length, overCapPaise: plan.build.overCapPaise, missing: plan.build.missing.length } as Prisma.InputJsonObject } });
    return { ok: true as const, briefId: brief.id, bookingId: booking.id };
  });
}

export { modelKeyFor };

const ITEM_KEYS: (keyof Entered)[] = ["items", "itemsText"];

/**
 * The customer changed a requirement. Their change is merged over what they entered before, the kit is built again for the
 * same house, and the draft order is updated in place. Lines they added by hand stay when the change is not about gear.
 */
export async function rebuildForRequirements(user: SessionUser, briefId: string, patch: Entered): Promise<Result<{ changedLines: number }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const brief = await db.brief.findFirst({ where: { id: briefId, creatorId: user.id } }); // ownership in the query
  if (!brief) return fail("We could not find that shoot.");
  const booking = await db.booking.findFirst({ where: { briefId, creatorId: user.id, status: "DRAFT" }, include: { items: true } });
  if (!booking) return fail("This order has been sent, so the requirements can no longer change.");

  const before = (brief.entered ?? {}) as Entered;
  const entered: Entered = { ...before };
  for (const [k, v] of Object.entries(patch) as [keyof Entered, unknown][]) if (v !== undefined) (entered as Record<string, unknown>)[k] = v;
  if (patch.dates) entered.days = null; // dates decide the days
  if (patch.days && !patch.dates) entered.dates = null;
  const touchesItems = ITEM_KEYS.some((k) => patch[k] !== undefined);

  const e = readBrief(brief.notes ?? "");
  const template = brief.shootType !== "custom" ? await db.kitTemplate.findUnique({ where: { shootType: entered.shootType || brief.shootType } }) : null;
  const plan = await planKit({
    entered, fromBrief: { ...e, shootType: brief.shootType === "custom" ? null : brief.shootType }, templateLines: (template?.lines ?? []) as { category: string; qty: number }[],
    houseId: booking.houseId, keep: touchesItems ? [] : booking.items.filter((l) => l.must && !l.suggested).map((l) => l.itemId),
  });
  if (!plan) return fail("That house has nothing free for those requirements. Try different ones.");

  const dates = plan.resolved.dates.value;
  const win = dates ? bookingWindow(dates.pickup, dates.return, new Date(0)) : null;
  const stored: StoredRequirements = { resolved: plan.resolved, build: { houseId: plan.house.id, pickupNote: `Pick up at ${plan.house.pickupLocation}, ${plan.house.name}`, overCapPaise: plan.build.overCapPaise, fixes: plan.build.fixes, missing: plan.build.missing } };
  return db.$transaction(async (tx) => {
    const items = await tx.item.findMany({ where: { id: { in: plan.build.lines.map((l) => l.itemId) }, houseId: plan.house.id } });
    const byId = new Map(items.map((i) => [i.id, i]));
    const keepSuggested = booking.items.filter((l) => l.suggested).map((l) => l.itemId); // suggestions wait for their own accept or dismiss
    const want = plan.build.lines.filter((l) => byId.has(l.itemId));
    await tx.bookingItem.deleteMany({ where: { bookingId: booking.id, itemId: { notIn: [...want.map((l) => l.itemId), ...keepSuggested] } } });
    const have = new Set((await tx.bookingItem.findMany({ where: { bookingId: booking.id }, select: { itemId: true } })).map((x) => x.itemId));
    for (const l of want) {
      const i = byId.get(l.itemId)!;
      if (have.has(l.itemId)) await tx.bookingItem.updateMany({ where: { bookingId: booking.id, itemId: l.itemId }, data: { must: l.must } });
      else await tx.bookingItem.create({ data: { bookingId: booking.id, itemId: i.id, must: l.must, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) } });
    }
    await tx.booking.update({ where: { id: booking.id }, data: { pickupAt: win?.ok ? win.pickupAt : null, returnAt: win?.ok ? win.returnAt : null } });
    await tx.brief.update({ where: { id: briefId }, data: { entered: entered as Prisma.InputJsonObject, resolved: stored as unknown as Prisma.InputJsonObject } });
    await tx.auditLog.create({ data: { actorId: user.id, action: "kit.rebuilt", entity: "Booking", entityId: booking.id, after: { items: want.length, overCapPaise: plan.build.overCapPaise } as Prisma.InputJsonObject } });
    return { ok: true as const, changedLines: want.length };
  });
}

function withType(stored: unknown, type: string | null): Prisma.InputJsonObject {
  const s = (stored ?? {}) as { resolved?: { shootType?: { origin: string } } };
  if (!type || !s.resolved || s.resolved.shootType?.origin === "ENTERED") return s as Prisma.InputJsonObject;
  return { ...s, resolved: { ...s.resolved, shootType: { value: type, origin: "FROM_BRIEF" } } } as unknown as Prisma.InputJsonObject;
}

/** Suggestions from a brief added to a kit that was started from the rack: they join as SUGGESTED rows to accept or dismiss. */
export async function mergeBriefSuggestions(user: SessionUser, bookingId: string, briefText: string): Promise<Result<{ added: number }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const booking = await db.booking.findFirst({ where: { id: bookingId, creatorId: user.id, status: "DRAFT" }, include: { items: true, brief: true } });
  if (!booking) return fail("We could not find that order.");
  const { extractBrief } = await import("@/lib/domain/brief-extract");
  const ex = extractBrief(briefText);
  const type = ex.shootType; const template = type ? await db.kitTemplate.findUnique({ where: { shootType: type } }) : null;
  // Suggestions come from the brief and the shoot type, not from the gear already asked for: that is in the kit.
  const plan = await planKit({ entered: { ...((booking.brief?.entered ?? {}) as Entered), items: null, itemsText: null }, fromBrief: { ...readBrief(briefText), shootType: type, days: ex.days, city: ex.location }, templateLines: (template?.lines ?? []) as { category: string; qty: number }[], houseId: booking.houseId });
  if (!plan) return { ok: true, added: 0 };
  const have = new Set(booking.items.map((l) => l.itemId));
  const stock = await db.item.findMany({ where: { id: { in: plan.build.lines.map((l) => l.itemId) } } });
  const add = stock.filter((i) => !have.has(i.id));
  await db.$transaction(async (tx) => {
    for (const i of add) await tx.bookingItem.create({ data: { bookingId, itemId: i.id, suggested: true, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) } });
    await tx.brief.update({ where: { id: booking.briefId! }, data: { notes: briefText, resolved: withType(booking.brief?.resolved, type), ...(type && booking.brief?.shootType === "custom" ? { shootType: type } : {}) } });
  });
  return { ok: true, added: add.length };
}

export async function decideSuggestion(user: SessionUser, bookingId: string, itemId: string, accept: boolean): Promise<Result> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const b = await db.booking.findFirst({ where: { id: bookingId, creatorId: user.id, status: "DRAFT" }, select: { id: true } });
  if (!b) return fail("We could not find that order.");
  if (accept) await db.bookingItem.updateMany({ where: { bookingId, itemId, suggested: true }, data: { suggested: false, must: true } });
  else await db.bookingItem.deleteMany({ where: { bookingId, itemId, suggested: true } });
  return { ok: true };
}
