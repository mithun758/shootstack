import { PrismaClient, type Role, type KycStatus, type DepositRuleType } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { itemDepositPaise } from "../lib/domain/deposit";
import { rentalDays } from "../lib/domain/pricing";
import { bookingLateFeePaise } from "../lib/domain/lateFees";

const db = new PrismaClient();
const paise = (rupees: number) => rupees * 100;

const houses = [
  { name: "Frame & Flare Rentals", address: "14, 80 Feet Road, Indiranagar, Bengaluru 560038", pickupLocation: "Ground floor, Indiranagar" },
  { name: "Lensworks Bengaluru", address: "221, 5th Block, Koramangala, Bengaluru 560095", pickupLocation: "Studio entrance, Koramangala" },
  { name: "Northlight Gear Co.", address: "7, Cunningham Road, Vasanth Nagar, Bengaluru 560052", pickupLocation: "Reception, Cunningham Road" },
];

type Seed = [name: string, category: string, valueRupees: number, dayRateRupees: number, components: string[]];
const catalogue: Seed[] = [
  ["Sony FX3 Cinema Line Camera", "CAMERA", 395000, 6500, ["Camera body", "Battery NP-FZ100 x2", "Charger", "Body cap", "XLR handle unit"]],
  ["Sony A7S III", "CAMERA", 320000, 5000, ["Camera body", "Battery NP-FZ100 x2", "Charger", "Body cap"]],
  ["Sony 24-70mm f/2.8 GM II", "LENS", 215000, 2800, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sony 16-35mm f/2.8 GM", "LENS", 190000, 2500, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sony 70-200mm f/2.8 GM II", "LENS", 250000, 3200, ["Lens", "Front cap", "Rear cap", "Hood", "Tripod foot"]],
  ["Sony 35mm f/1.4 GM", "LENS", 145000, 2000, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sigma 18-35mm f/1.8 Art", "LENS", 75000, 1400, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Sigma 85mm f/1.4 DG DN", "LENS", 90000, 1500, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Tamron 28-75mm f/2.8 G2", "LENS", 80000, 1200, ["Lens", "Front cap", "Rear cap", "Hood"]],
  ["Samyang 12mm T2.2 Cine", "LENS", 55000, 1100, ["Lens", "Front cap", "Rear cap", "Gear ring"]],
  ["Aputure 300d II", "LIGHTING", 105000, 2200, ["Light head", "Control box", "Reflector", "Power cable", "Head cable", "Carry case"]],
  ["Aputure 120d II", "LIGHTING", 70000, 1500, ["Light head", "Control box", "Reflector", "Power cable", "Carry case"]],
  ["Aputure Amaran 200x", "LIGHTING", 42000, 1100, ["Light head", "Controller", "Reflector", "Power adapter", "Carry bag"]],
  ["Aputure Amaran 100x", "LIGHTING", 28000, 800, ["Light head", "Reflector", "Power adapter", "Carry bag"]],
  ["Aputure MC Pro RGB (4 kit)", "LIGHTING", 68000, 1300, ["Light x4", "Charging case", "Diffusers x4", "Clamps x4"]],
  ["Godox SL60W", "LIGHTING", 14000, 450, ["Light head", "Reflector", "Power cable"]],
  ["Godox VL300", "LIGHTING", 52000, 1200, ["Light head", "Reflector", "Power cable", "Carry case"]],
  ["Nanlite Forza 60B", "LIGHTING", 36000, 900, ["Light head", "Reflector", "Power adapter", "Carry bag"]],
  ["Nanlite PavoTube II 30X (2 kit)", "LIGHTING", 42000, 1000, ["Tube x2", "Power adapters x2", "Mounts x2", "Carry case"]],
  ["Aputure Lightdome II", "LIGHTING", 22000, 600, ["Softbox", "Bowens ring", "Grid", "Carry bag"]],
  ["Manfrotto Nitrotech 612 Tripod", "LIGHTING", 38000, 700, ["Tripod", "Fluid head", "Carry bag"]],
  ["DJI RS 3 Pro", "GIMBAL", 82000, 1800, ["Gimbal", "Battery grip", "Quick-release plate", "Tripod base", "Carry case", "Charging cable"]],
  ["DJI RS 3", "GIMBAL", 52000, 1200, ["Gimbal", "Quick-release plate", "Tripod base", "Carry case", "Charging cable"]],
  ["DJI RS 4 Pro Combo", "GIMBAL", 95000, 2000, ["Gimbal", "Briefcase handle", "Extended grip", "Focus motor", "Carry case"]],
  ["DJI RSC 2", "GIMBAL", 38000, 900, ["Gimbal", "Quick-release plate", "Tripod base", "Carry case"]],
  ["Zhiyun Crane 4", "GIMBAL", 62000, 1300, ["Gimbal", "Handle grip", "Quick-release plate", "Carry case"]],
  ["Zhiyun Weebill 3S", "GIMBAL", 36000, 800, ["Gimbal", "Handle grip", "Tripod base", "Carry case"]],
  ["DJI Ronin 4D Handle Kit", "GIMBAL", 120000, 2600, ["Gimbal stabiliser", "Handle", "Battery", "Carry case"]],
  ["Sennheiser MKE 600", "AUDIO", 30000, 600, ["Shotgun mic", "Foam windshield", "Shock mount", "XLR cable"]],
  ["Rode NTG5", "AUDIO", 34000, 650, ["Shotgun mic", "Windshield", "Shock mount", "Pouch"]],
  ["Rode Wireless PRO", "AUDIO", 32000, 700, ["Receiver", "Transmitters x2", "Lavalier mics x2", "Charging case"]],
  ["DJI Mic 2 (2 TX kit)", "AUDIO", 24000, 600, ["Receiver", "Transmitters x2", "Charging case", "Windscreens"]],
  ["Zoom H6 Recorder", "AUDIO", 28000, 550, ["Recorder", "Capsule X/Y", "SD card", "Batteries x4"]],
  ["Hollyland Mars 4K Monitor TX/RX", "AUDIO", 48000, 1200, ["Transmitter", "Receiver", "Antennas", "Cables", "Carry case"]],
  ["SmallHD Indie 7 Monitor", "CAMERA", 110000, 1600, ["Monitor", "Sun hood", "Battery plate", "HDMI cable"]],
  ["Atomos Ninja V+", "CAMERA", 92000, 1400, ["Recorder", "Battery x2", "Charger", "HDMI cable"]],
  ["Tilta Camera Cage for FX3", "CAMERA", 18000, 400, ["Cage", "Top handle", "Allen keys"]],
  ["SmallRig Matte Box Kit", "CAMERA", 24000, 500, ["Matte box", "Rod adapters", "Filter tray", "Flags"]],
  ["Tiffen ND Filter Set 82mm", "LENS", 16000, 350, ["ND 0.6", "ND 0.9", "ND 1.2", "Pouch"]],
  ["Kino Flo Diva-Lite 415", "LIGHTING", 88000, 1700, ["Fixture", "Ballast", "Barn doors", "Power cable", "Carry case"]],
];

type U = { phone: string; role: Role; houseIdx?: number; creator?: { name: string; dob: string; handle: string; kyc: KycStatus } };
const users: U[] = [
  { phone: "+919000000001", role: "OPS" },
  { phone: "+919000000002", role: "HOUSE_ADMIN", houseIdx: 0 },
  { phone: "+919000000005", role: "HOUSE_ADMIN", houseIdx: 1 },
  { phone: "+919000000006", role: "HOUSE_ADMIN", houseIdx: 2 },
  { phone: "+919000000003", role: "WAREHOUSE", houseIdx: 0 },
  { phone: "+919000000007", role: "WAREHOUSE", houseIdx: 1 },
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
    const serial = `${category.slice(0, 3)}-${String(1000 + i)}`;
    const ruleType: DepositRuleType = value < 30000 ? "FIXED" : "PERCENT_OF_VALUE";
    const ruleAmount = ruleType === "FIXED" ? paise(Math.round(value * 0.5)) : 25;
    await db.item.upsert({
      where: { houseId_serial: { houseId: house.id, serial } },
      update: {},
      create: {
        houseId: house.id, name, category, serial,
        valueInrPaise: paise(value), dayRateInrPaise: paise(rate),
        depositRuleType: ruleType, depositRuleAmount: ruleAmount,
        components, photos: [], qrCode: `SS-${randomBytes(5).toString("hex").toUpperCase()}`,
      },
    });
  }

  const templates: Record<string, { category: string; qty: number }[]> = {
    product: [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 2 }, { category: "LIGHTING", qty: 3 }],
    interview: [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 1 }, { category: "LIGHTING", qty: 2 }, { category: "AUDIO", qty: 2 }],
    "travel vlog": [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 1 }, { category: "GIMBAL", qty: 1 }, { category: "AUDIO", qty: 1 }],
    food: [{ category: "CAMERA", qty: 1 }, { category: "LENS", qty: 2 }, { category: "LIGHTING", qty: 2 }],
  };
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
