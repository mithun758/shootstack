import { PrismaClient, type Role, type KycStatus, type DepositRuleType } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { itemDepositPaise } from "../lib/domain/deposit";
import { rentalDays } from "../lib/domain/pricing";
import { bookingLateFeePaise } from "../lib/domain/lateFees";
import { CATALOGUE as catalogue, HOUSES as houses, TEMPLATES as templates, serialFor } from "./demo-world";
import { imageKeyFor } from "../lib/gear-models";
import { modelKeyFor } from "../lib/gear-catalogue";

const db = new PrismaClient();
const paise = (rupees: number) => rupees * 100;

type U = { phone: string; role: Role; houseIdx?: number; creator?: { name: string; dob: string; handle: string; kyc: KycStatus } };
const users: U[] = [
  { phone: "+919000000001", role: "OPS" },
  { phone: "+919000000002", role: "HOUSE_ADMIN", houseIdx: 0 },
  { phone: "+919000000005", role: "HOUSE_ADMIN", houseIdx: 1 },
  { phone: "+919000000006", role: "HOUSE_ADMIN", houseIdx: 2 },
  { phone: "+919000000003", role: "WAREHOUSE", houseIdx: 0 },
  { phone: "+919000000007", role: "WAREHOUSE", houseIdx: 1 },
  { phone: "+919000000008", role: "INVENTORY", houseIdx: 0 },
  { phone: "+919000000004", role: "AGENCY" },
  { phone: "+919000000011", role: "CREATOR", creator: { name: "Ananya Rao", dob: "1998-03-14", handle: "@ananya.frames", kyc: "ACTIVE" } },
  { phone: "+919000000012", role: "CREATOR", creator: { name: "Rohan Mehta", dob: "1996-09-02", handle: "@rohanontheroad", kyc: "ACTIVE" } },
  { phone: "+919000000013", role: "CREATOR", creator: { name: "Meera Iyer", dob: "2001-06-21", handle: "@meeracooks", kyc: "PENDING" } },
  { phone: "+919000000014", role: "CREATOR", creator: { name: "Karthik Nair", dob: "1999-01-30", handle: "@karthik.reviews", kyc: "PENDING" } },
  { phone: "+919000000015", role: "CREATOR", creator: { name: "Zoya Khan", dob: "1997-11-08", handle: "@zoyakhan.studio", kyc: "REJECTED" } },
];

async function main() {
  const houseRows = [];
  for (const h of houses) {
    const existing = await db.rentalHouse.findFirst({ where: { name: h.name } });
    houseRows.push(existing ?? (await db.rentalHouse.create({ data: h })));
  }

  for (const [i, [name, category, value, rate, components]] of catalogue.entries()) {
    const house = houseRows[i % 3];
    const serial = serialFor(i, category);
    const ruleType: DepositRuleType = value < 30000 ? "FIXED" : "PERCENT_OF_VALUE";
    const ruleAmount = ruleType === "FIXED" ? paise(Math.round(value * 0.5)) : 25;
    await db.item.upsert({
      where: { houseId_serial: { houseId: house.id, serial } },
      update: { imageKey: imageKeyFor(name), modelKey: modelKeyFor(name) },
      create: {
        houseId: house.id, name, category, serial,
        valueInrPaise: paise(value), dayRateInrPaise: paise(rate),
        depositRuleType: ruleType, depositRuleAmount: ruleAmount,
        imageKey: imageKeyFor(name), modelKey: modelKeyFor(name), components, photos: [], qrCode: `SS-${randomBytes(5).toString("hex").toUpperCase()}`,
      },
    });
  }

  for (const [shootType, lines] of Object.entries(templates)) {
    await db.kitTemplate.upsert({ where: { shootType }, update: { lines }, create: { shootType, lines } });
  }

  for (const u of users) {
    const user = await db.user.upsert({
      where: { phone: u.phone },
      update: { role: u.role, houseId: u.houseIdx !== undefined ? houseRows[u.houseIdx].id : null, whatsappOptIn: true },
      create: { phone: u.phone, role: u.role, whatsappOptIn: true, houseId: u.houseIdx !== undefined ? houseRows[u.houseIdx].id : null },
    });
    if (u.creator) {
      await db.creatorProfile.upsert({
        where: { userId: user.id },
        update: { kycStatus: u.creator.kyc },
        create: { userId: user.id, name: u.creator.name, dob: new Date(u.creator.dob), socialHandle: u.creator.handle, kycStatus: u.creator.kyc },
      });
    }
  }
  await seedDemoBookings(houseRows[0].id);
  console.log(`Seeded ${houseRows.length} houses, ${catalogue.length} items, ${Object.keys(templates).length} templates, ${users.length} users`);
}

main().finally(() => db.$disconnect());

/** Demo bookings so the calendar has something to show. Idempotent: replaced on every run. */
async function seedDemoBookings(houseId: string) {
  const house = await db.rentalHouse.findUniqueOrThrow({ where: { id: houseId } });
  const items = await db.item.findMany({ where: { houseId }, orderBy: { serial: "asc" } });
  const creators = await db.user.findMany({ where: { role: "CREATOR", creator: { kycStatus: "ACTIVE" } }, orderBy: { phone: "asc" } });
  if (items.length < 10 || creators.length < 2) return;

  const old = await db.booking.findMany({ where: { code: { startsWith: "SEED-" } }, select: { id: true } });
  for (const b of old) {
    await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ${b.id}::uuid`;
    await db.damageConcern.deleteMany({ where: { bookingId: b.id } });
    await db.handover.deleteMany({ where: { bookingItem: { bookingId: b.id } } });
    await db.deposit.deleteMany({ where: { bookingId: b.id } });
    await db.payment.deleteMany({ where: { bookingId: b.id } });
    await db.bookingItem.deleteMany({ where: { bookingId: b.id } });
    await db.booking.delete({ where: { id: b.id } });
  }
  await db.item.update({ where: { id: items[4].id }, data: { status: "UNDER_REPAIR" } });

  const base = new Date(); base.setUTCHours(4, 30, 0, 0); // 10:00 IST today
  const at = (days: number, hours = 0) => new Date(base.getTime() + days * 86_400_000 + hours * 3_600_000);
  const plan = [
    { code: "SEED-1", who: 0, items: [0], from: at(1), to: at(3), status: "APPROVED" as const },
    { code: "SEED-2", who: 1, items: [0], from: at(3, 5), to: at(5), status: "FUNDED" as const },
    { code: "SEED-3", who: 0, items: [1], from: at(-1), to: at(1, 8), status: "PICKED_UP" as const },
    { code: "SEED-4", who: 1, items: [2], from: at(6, -1), to: at(9, -1), status: "APPROVED" as const },
    { code: "SEED-5", who: 0, items: [3], from: at(2, 1), to: at(4, 1), status: "FUNDED" as const },
    { code: "SEED-6", who: 1, items: [5, 6], from: at(8), to: at(10), status: "APPROVED" as const },
    // To try Scan Mode: one funded booking whose pickup is today, and one that is out and past its return time.
    { code: "SEED-7", who: 0, items: [8], from: at(0, 0.5), to: at(2), status: "FUNDED" as const },
    { code: "SEED-8", who: 1, items: [9], from: at(-4), to: at(-1, 3), status: "PICKED_UP" as const },
  ];
  for (const p of plan) {
    // Consistent with the real rules: deposits by item rule, rental quoted per day, and FUNDED or later means both were paid.
    const chosen = p.items.map((i) => items[i]);
    const lines = chosen.map((i) => ({ itemId: i.id, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise), lineStatus: "APPROVED" as const }));
    const quote = lines.reduce((sum, l) => sum + l.dayRatePaise, 0) * rentalDays(p.from, p.to);
    const deposit = lines.reduce((sum, l) => sum + l.depositPaise, 0);
    const paid = p.status !== "APPROVED"; // FUNDED or later means both payments were made
    const booking = await db.booking.create({
      data: { code: p.code, creatorId: creators[p.who].id, houseId, pickupAt: p.from, returnAt: p.to, status: p.status, fundingMode: "AGENCY", quotePaise: quote, items: { create: lines } },
    });
    if (paid) {
      const now = new Date();
      await db.payment.createMany({ data: [
        { bookingId: booking.id, kind: "RENTAL", payer: "AGENCY", provider: "simulated", providerRef: `seed-${p.code}-rental`, groupRef: `seed-${p.code}-rental`, amountPaise: quote, status: "PAID", paidAt: now },
        { bookingId: booking.id, kind: "DEPOSIT", payer: "CREATOR", provider: "simulated", providerRef: `seed-${p.code}-deposit`, groupRef: `seed-${p.code}-deposit`, providerPaymentId: `pay_seed_${p.code}`, amountPaise: deposit, status: "PAID", paidAt: now },
      ] });
      await db.deposit.create({ data: { bookingId: booking.id, heldPaise: deposit, status: "HELD" } });
    }
    if (p.status === "PICKED_UP") {
      if (p.to < new Date()) {
        // Past its return time with everything still out: flagged, with the running late fee the job would have worked out.
        const fee = bookingLateFeePaise(lines.map((l) => ({ dayRatePaise: l.dayRatePaise, returnedAt: null })), { returnAt: p.to, now: new Date(), pct: house.lateFeePerDayPct, graceMinutes: house.lateGraceMinutes });
        await db.booking.update({ where: { id: booking.id }, data: { overdue: true, lateFeePaise: fee } });
      }
      for (const l of await db.bookingItem.findMany({ where: { bookingId: booking.id }, include: { item: true } })) {
        const checklist = Object.fromEntries(l.item.components.map((c) => [c, "present"]));
        const scannedBy = (await db.user.findFirstOrThrow({ where: { role: "WAREHOUSE", houseId } })).id;
        const h = await db.handover.create({ data: { bookingItemId: l.id, type: "PICKUP", scannedBy, scannedAt: p.from, checklist, photoPaths: [], condition: "OK", notes: null } });
        // The passport is append-only, so a re-seed must not add the same entry twice.
        const exists = await db.passportEntry.findFirst({ where: { itemId: l.itemId, kind: "HANDOVER", AND: [{ payload: { path: ["bookingCode"], equals: p.code } }, { payload: { path: ["phase"], equals: "PICKUP" } }] } });
        if (!exists) await db.passportEntry.create({ data: { itemId: l.itemId, bookingId: booking.id, kind: "HANDOVER", payload: { handoverId: h.id, phase: "PICKUP", bookingCode: p.code, renterName: "Demo renter", condition: "OK", notes: null, components: l.item.components.length, missing: [], photoPaths: [], at: p.from.toISOString() } } });
      }
    }
    const end = new Date(p.to.getTime() + house.bufferHours * 3_600_000); // buffer after return only
    for (const i of p.items) {
      await db.$executeRaw`INSERT INTO "ItemReservation" (id, "itemId", "bookingId", period)
        VALUES (gen_random_uuid(), ${items[i].id}::uuid, ${booking.id}::uuid, tstzrange(${p.from}::timestamptz, ${end}::timestamptz, '[)'))`;
    }
  }
}
