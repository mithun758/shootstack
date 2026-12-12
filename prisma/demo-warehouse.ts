/**
 * pnpm tsx prisma/demo-warehouse.ts
 * Three funded orders for the demo renter (+919000000011) at the first house, each in a different place in the warehouse's
 * hands: a pick at 2 of 5 scanned, an order packed and waiting for its pickup slot, and a pick with a change waiting for approval.
 * Safe to run again: it removes its own orders (codes starting DMO-) first.
 */
try { process.loadEnvFile(".env.local"); } catch { /* env may already be set */ }
import { PrismaClient } from "@prisma/client";
import { substitutionDiff } from "../lib/domain/jobs";

const db = new PrismaClient();
const DAY = 86_400_000;

async function main() {
  const renter = await db.user.findUniqueOrThrow({ where: { phone: "+919000000011" } });
  const staff = await db.user.findUniqueOrThrow({ where: { phone: "+919000000003" } });
  const house = await db.rentalHouse.findUniqueOrThrow({ where: { id: staff.houseId! } });
  // Clear earlier demo orders.
  const old = await db.booking.findMany({ where: { code: { startsWith: "DMO-" } }, select: { id: true } }); const oldIds = old.map((b) => b.id);
  if (oldIds.length) {
    const lines = await db.bookingItem.findMany({ where: { bookingId: { in: oldIds } }, select: { id: true } });
    const jobs = await db.job.findMany({ where: { bookingId: { in: oldIds } }, select: { id: true } });
    await db.substitution.deleteMany({ where: { bookingItemId: { in: lines.map((l) => l.id) } } });
    await db.pickScan.deleteMany({ where: { jobId: { in: jobs.map((j) => j.id) } } }); await db.jobEvent.deleteMany({ where: { jobId: { in: jobs.map((j) => j.id) } } }); await db.job.deleteMany({ where: { id: { in: jobs.map((j) => j.id) } } });
    await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ANY(${oldIds}::uuid[])`;
    await db.payment.deleteMany({ where: { bookingId: { in: oldIds } } }); await db.deposit.deleteMany({ where: { bookingId: { in: oldIds } } });
    await db.bookingItem.deleteMany({ where: { bookingId: { in: oldIds } } }); await db.booking.deleteMany({ where: { id: { in: oldIds } } });
  }
  const all = await db.item.findMany({ where: { houseId: house.id, status: "AVAILABLE", modelKey: { not: null } }, orderBy: { name: "asc" } });
  const win0 = new Date(Date.now() + 2 * 3_600_000 - DAY), win1 = new Date(Date.now() + 2 * 3_600_000 + 3 * DAY);
  const taken = await db.$queryRaw<{ itemId: string }[]>`SELECT DISTINCT "itemId" FROM "ItemReservation" WHERE period && tstzrange(${win0}::timestamptz, ${win1}::timestamptz, '[)')`;
  const busy = new Set(taken.map((t) => t.itemId));
  const free = all.filter((i) => !busy.has(i.id)); // only what nobody else holds over these days
  const used = new Set<string>();
  const take = (n: number) => { const out = free.filter((i) => !used.has(i.id)).slice(0, n); out.forEach((i) => used.add(i.id)); return out; };
  const pickup = new Date(Date.now() + 2 * 3_600_000), ret = new Date(pickup.getTime() + 2 * DAY);

  async function order(code: string, items: ReturnType<typeof take>, packed: boolean) {
    const brief = await db.brief.create({ data: { creatorId: renter.id, shootType: "custom", status: "KIT_SENT" } });
    const dep = items.reduce((n, i) => n + (i.depositRuleType === "FIXED" ? i.depositRuleAmount : Math.round((i.valueInrPaise * i.depositRuleAmount) / 100)), 0);
    const b = await db.booking.create({ data: { code, creatorId: renter.id, houseId: house.id, briefId: brief.id, status: "FUNDED", fundingMode: "CREATOR", pickupAt: pickup, returnAt: ret, quotePaise: items.reduce((n, i) => n + i.dayRateInrPaise * 2, 0), packedAt: packed ? new Date() : null,
      items: { create: items.map((i) => ({ itemId: i.id, dayRatePaise: i.dayRateInrPaise, depositPaise: i.depositRuleType === "FIXED" ? i.depositRuleAmount : Math.round((i.valueInrPaise * i.depositRuleAmount) / 100), lineStatus: "APPROVED" as const, must: true })) } }, include: { items: true } });
    for (const i of items) await db.$executeRaw`INSERT INTO "ItemReservation" ("id","itemId","bookingId",period) VALUES (gen_random_uuid(), ${i.id}::uuid, ${b.id}::uuid, tstzrange(${pickup}::timestamptz, ${new Date(ret.getTime() + house.bufferHours * 3_600_000)}::timestamptz, '[)'))`;
    await db.payment.createMany({ data: [{ bookingId: b.id, kind: "RENTAL", payer: "CREATOR", provider: "simulated", providerRef: `${code}-r`, groupRef: `${code}-r`, amountPaise: b.quotePaise ?? 0, status: "PAID", paidAt: new Date() }, { bookingId: b.id, kind: "DEPOSIT", payer: "CREATOR", provider: "simulated", providerRef: `${code}-d`, groupRef: `${code}-d`, amountPaise: dep, status: "PAID", paidAt: new Date() }] });
    await db.deposit.create({ data: { bookingId: b.id, heldPaise: dep, status: "HELD" } });
    return b;
  }
  const { syncJobs } = await import("../lib/db/jobs");

  // 1. A pick at 2 / 5, so the renter's tracker shows packing.
  const a = await order("DMO-PICK2", take(Math.min(5, free.length - 6)), false); await syncJobs(db, a.id);
  const jobA = await db.job.findFirstOrThrow({ where: { bookingId: a.id, type: "PICK" } });
  for (const l of a.items.slice(0, 2)) { const it = free.find((i) => i.id === l.itemId)!; await db.pickScan.create({ data: { jobId: jobA.id, bookingItemId: l.id, itemId: l.itemId, scannedBy: staff.id, bin: it.bin } }); await db.jobEvent.create({ data: { jobId: jobA.id, actorId: staff.id, kind: "SCAN", payload: { item: it.name, bin: it.bin, done: 1, total: 5 } } }); }
  await db.job.update({ where: { id: jobA.id }, data: { status: "IN_PROGRESS", claimedBy: staff.id, claimedAt: new Date() } });

  // 2. Packed, waiting for the customer's pickup slot.
  const r = await order("DMO-READY", take(3), true); await syncJobs(db, r.id);
  const jobR = await db.job.findFirstOrThrow({ where: { bookingId: r.id, type: "PICK" } });
  for (const l of r.items) await db.pickScan.create({ data: { jobId: jobR.id, bookingItemId: l.id, itemId: l.itemId, scannedBy: staff.id } });
  await db.job.update({ where: { id: jobR.id }, data: { status: "DONE", doneAt: new Date(), claimedBy: staff.id } });
  await db.jobEvent.create({ data: { jobId: jobR.id, actorId: staff.id, kind: "DONE", payload: { total: 3 } } });

  // 3. A pick with a different model offered in place of one item, waiting for approval.
  const items3 = take(2); const spare = take(1)[0] ?? all.find((i) => !used.has(i.id) && !items3.some((x) => x.id === i.id) && i.modelKey !== items3[0].modelKey)!;
  const s = await order("DMO-SWAP", items3, false); await syncJobs(db, s.id);
  const line = s.items[0], from = items3[0];
  const diff = substitutionDiff({ dayRatePaise: line.dayRatePaise, depositPaise: line.depositPaise }, { dayRatePaise: spare.dayRateInrPaise, depositPaise: spare.depositRuleType === "FIXED" ? spare.depositRuleAmount : Math.round((spare.valueInrPaise * spare.depositRuleAmount) / 100) }, 2);
  await db.substitution.create({ data: { bookingItemId: line.id, fromItemId: from.id, toItemId: spare.id, proposedBy: staff.id, ...diff } });
  console.log("demo warehouse orders ready: DMO-PICK2, DMO-READY, DMO-SWAP");
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
