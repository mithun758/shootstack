import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("@/lib/services/storage", () => ({ BUCKETS: { itemPhotos: "item-photos", idDocuments: "id-documents", conditionPhotos: "condition-photos", briefs: "briefs" }, storage: { upload: async () => {}, signedUrls: async () => ({}), remove: async () => {} } }));
process.env.PAYMENT_PROVIDER = "simulated";
process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";
process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;
const HOUR = 3_600_000;

run("handover, inspection, concerns and overdue against real Postgres", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = `ho${Date.now().toString(36)}`;
  const phone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  type U = Awaited<ReturnType<typeof mkUser>>;
  let houseA = "", houseB = "", itemA = "", itemB = "", itemC = "", itemOther = "";
  let ana: U, ben: U, staffA: U, staffB: U, adminA: U, adminB: U;

  async function mkUser(role: "CREATOR" | "WAREHOUSE" | "HOUSE_ADMIN", houseId?: string, name = "x") {
    return db.user.create({ data: { phone: phone(), role, houseId: houseId ?? null, ...(role === "CREATOR" ? { creator: { create: { name: `${tag} ${name}`, dob: new Date("1995-01-01"), socialHandle: "@h", kycStatus: "ACTIVE" } } } : {}) }, include: { creator: true } });
  }
  const as = (u: U) => db.user.findUniqueOrThrow({ where: { id: u.id }, include: { creator: true } });

  beforeAll(async () => {
    houseA = (await db.rentalHouse.create({ data: { name: `${tag} A`, address: "t", pickupLocation: "t", lateFeePerDayPct: 50, lateGraceMinutes: 60 } })).id;
    houseB = (await db.rentalHouse.create({ data: { name: `${tag} B`, address: "t", pickupLocation: "t" } })).id;
    const mk = (houseId: string, serial: string, category: string, rate = 400_000) => db.item.create({ data: { houseId, name: `${tag} ${serial}`, category, serial, valueInrPaise: 10_000_000, dayRateInrPaise: rate, depositRuleType: "FIXED", depositRuleAmount: 100, components: ["Body", "Battery"], photos: [], qrCode: `${tag.toUpperCase()}-${serial}` } });
    itemA = (await mk(houseA, "A", "CAMERA")).id; itemB = (await mk(houseA, "B", "LENS", 200_000)).id; itemC = (await mk(houseA, "C", "LIGHTING")).id; itemOther = (await mk(houseB, "X", "LENS")).id;
    ana = await mkUser("CREATOR", undefined, "Ana"); ben = await mkUser("CREATOR", undefined, "Ben");
    staffA = await mkUser("WAREHOUSE", houseA); staffB = await mkUser("WAREHOUSE", houseB);
    adminA = await mkUser("HOUSE_ADMIN", houseA); adminB = await mkUser("HOUSE_ADMIN", houseB);
  });

  afterAll(async () => {
    const bs = (await db.booking.findMany({ where: { houseId: { in: [houseA, houseB] } }, select: { id: true } })).map((b) => b.id);
    await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ANY(${bs}::uuid[])`;
    await db.damageConcern.deleteMany({ where: { bookingId: { in: bs } } });
    const lines = (await db.bookingItem.findMany({ where: { bookingId: { in: bs } }, select: { id: true } })).map((l) => l.id);
    await db.handover.deleteMany({ where: { bookingItemId: { in: lines } } });
    await db.deposit.deleteMany({ where: { bookingId: { in: bs } } });
    await db.payment.deleteMany({ where: { bookingId: { in: bs } } });
    await db.bookingItem.deleteMany({ where: { bookingId: { in: bs } } });
    await db.booking.deleteMany({ where: { id: { in: bs } } });
    const users = [ana, ben, staffA, staffB, adminA, adminB].map((u) => u.id);
    await db.notification.deleteMany({ where: { userId: { in: users } } });
    await db.creatorProfile.deleteMany({ where: { userId: { in: [ana.id, ben.id] } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    // The passport is append-only by design, so its rows are left behind with their (deleted) items' ids; items are removed last.
    await db.$executeRaw`ALTER TABLE "PassportEntry" DISABLE TRIGGER passport_append_only`;
    await db.passportEntry.deleteMany({ where: { itemId: { in: [itemA, itemB, itemC, itemOther] } } });
    await db.$executeRaw`ALTER TABLE "PassportEntry" ENABLE TRIGGER passport_append_only`;
    await db.item.deleteMany({ where: { houseId: { in: [houseA, houseB] } } });
    await db.rentalHouse.deleteMany({ where: { id: { in: [houseA, houseB] } } });
    await db.$disconnect();
  });

  /** A funded booking whose pickup is today (IST), with the deposit already held. */
  async function funded(o: { creator?: U; items?: string[]; status?: "FUNDED" | "PICKED_UP"; returnInHours?: number; handedOver?: boolean } = {}) {
    const items = o.items ?? [itemA];
    const todayIst = (await import("@/lib/domain/time")).istDayStart((await import("@/lib/domain/time")).IST.dateKey(new Date()));
    const pickupAt = new Date(todayIst.getTime() + 10 * HOUR);
    const returnAt = o.returnInHours !== undefined ? new Date(Date.now() + o.returnInHours * HOUR) : new Date(pickupAt.getTime() + 2 * 86_400_000);
    const b = await db.booking.create({
      data: {
        code: `H-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, creatorId: (o.creator ?? ana).id, houseId: houseA, status: o.status ?? "FUNDED", fundingMode: "AGENCY", quotePaise: 1_000_000, pickupAt, returnAt,
        items: { create: items.map((i) => ({ itemId: i, dayRatePaise: i === itemB ? 200_000 : 400_000, depositPaise: 1_250_000, lineStatus: "APPROVED" as const })) },
      },
      include: { items: true },
    });
    const dep = items.length * 1_250_000;
    await db.payment.createMany({ data: [
      { bookingId: b.id, kind: "RENTAL", payer: "AGENCY", provider: "simulated", providerRef: `${b.code}-r`, groupRef: `${b.code}-r`, amountPaise: 1_000_000, status: "PAID", paidAt: new Date() },
      { bookingId: b.id, kind: "DEPOSIT", payer: "CREATOR", provider: "simulated", providerRef: `${b.code}-d`, groupRef: `${b.code}-d`, providerPaymentId: `pay_${b.code}`, amountPaise: dep, status: "PAID", paidAt: new Date() },
    ] });
    await db.deposit.create({ data: { bookingId: b.id, heldPaise: dep, status: "HELD" } });
    if (o.handedOver) for (const l of b.items) await db.handover.create({ data: { bookingItemId: l.id, type: "PICKUP", scannedBy: staffA.id, checklist: { Body: "present", Battery: "present" }, photoPaths: [], condition: "OK" } });
    return b;
  }

  const cat = (id: string) => (id === itemA ? "CAMERA" : id === itemB ? "LENS" : "LIGHTING");
  async function photos(b: { houseId: string; id: string }, itemId: string, phase: "PICKUP" | "RETURN", shots?: string[]) {
    const { handoverPrefix } = await import("@/lib/db/handovers");
    const { requiredShots } = await import("@/lib/domain/handover");
    return (shots ?? requiredShots(cat(itemId))).map((s) => `${handoverPrefix(b.houseId, b.id, itemId, phase)}${s}-${crypto.randomUUID()}.jpg`);
  }
  async function handover(staff: U, b: { houseId: string; id: string }, itemId: string, phase: "PICKUP" | "RETURN", o: { condition?: "OK" | "DAMAGED"; notes?: string; checklist?: Record<string, "present" | "missing">; paths?: string[] } = {}) {
    const { confirmHandover } = await import("@/lib/db/handovers");
    return confirmHandover(await as(staff), { bookingId: b.id, itemId, phase, checklist: o.checklist ?? { Body: "present", Battery: "present" }, photoPaths: o.paths ?? (await photos(b, itemId, phase)), condition: o.condition ?? "OK", notes: o.notes ?? "" });
  }

  it("the scan home shows only this house's pickups today and what is out", async () => {
    const { scanHome } = await import("@/lib/db/handovers");
    const today = await funded(); const out = await funded({ status: "PICKED_UP", handedOver: true, creator: ben });
    const home = await scanHome(await as(staffA));
    expect(home.pickups.map((b) => b.id)).toContain(today.id);
    expect(home.out.map((b) => b.id)).toContain(out.id);
    expect(home.pickups.find((b) => b.id === today.id)!.lines[0]).toMatchObject({ handedOver: false, returned: false });
    expect(home.out.find((b) => b.id === out.id)!.lines[0]).toMatchObject({ handedOver: true, returned: false });
    const other = await scanHome(await as(staffB));
    expect([...other.pickups, ...other.out].filter((b) => [today.id, out.id].includes(b.id))).toHaveLength(0);
    expect(await scanHome(await as(ana))).toEqual({ pickups: [], out: [] }); // not staff
  });

  it("acceptance 4: the wrong item gets a specific error, the right one starts the handover, and the pickup is timed by the server", async () => {
    const { beginScan } = await import("@/lib/db/handovers");
    const mine = await funded({ creator: ana, items: [itemA] });
    const theirs = await funded({ creator: ben, items: [itemB] });
    const staff = await as(staffA);

    // Ben's lens is not Ana's: the message says whose it is
    expect(await beginScan(staff, { bookingId: mine.id, phase: "PICKUP", code: `${tag.toUpperCase()}-B` })).toMatchObject({ ok: false, code: "BOOKED_FOR_SOMEONE_ELSE", message: expect.stringMatching(new RegExp(`booked for ${tag} Ben on .*, not ${tag} Ana`)) });
    // an item no one booked, an unknown label, another house's item
    expect(await beginScan(staff, { bookingId: mine.id, phase: "PICKUP", code: `${tag.toUpperCase()}-C` })).toMatchObject({ ok: false, code: "NOT_IN_BOOKING" });
    expect(await beginScan(staff, { bookingId: mine.id, phase: "PICKUP", code: "SS-NOSUCHCODE" })).toMatchObject({ ok: false, code: "UNKNOWN_LABEL", message: expect.stringContaining("do not recognise") });
    expect(await beginScan(staff, { bookingId: mine.id, phase: "PICKUP", code: `${tag.toUpperCase()}-X` })).toMatchObject({ ok: false, code: "OTHER_HOUSE_ITEM" });
    // codes are forgiving about case and spaces
    const ok = await beginScan(staff, { bookingId: mine.id, phase: "PICKUP", code: `  ${tag.toLowerCase()}-a ` });
    expect(ok).toMatchObject({ ok: true, task: { name: `${tag} A`, category: "CAMERA", components: ["Body", "Battery"], renterName: `${tag} Ana`, itemId: itemA } });
    if (ok.ok) expect(ok.task.shots.map((s) => s.key)).toEqual(["front", "back", "mount", "screen"]);

    // and only the right staff, in the right house
    expect(await beginScan(await as(staffB), { bookingId: mine.id, phase: "PICKUP", code: `${tag.toUpperCase()}-A` })).toMatchObject({ ok: false });
    expect(await beginScan(await as(ana) as never, { bookingId: mine.id, phase: "PICKUP", code: `${tag.toUpperCase()}-A` })).toMatchObject({ ok: false, message: "You do not have access to do that." });

    // wrong date and unpaid are refused too
    await db.booking.update({ where: { id: theirs.id }, data: { pickupAt: new Date(Date.now() + 3 * 86_400_000) } });
    expect(await beginScan(staff, { bookingId: theirs.id, phase: "PICKUP", code: `${tag.toUpperCase()}-B` })).toMatchObject({ ok: false, code: "WRONG_DATE_EARLY" });
    await db.booking.update({ where: { id: theirs.id }, data: { status: "APPROVED" } });
    expect(await beginScan(staff, { bookingId: theirs.id, phase: "PICKUP", code: `${tag.toUpperCase()}-B` })).toMatchObject({ ok: false, code: "NOT_FUNDED" });

    // confirm: the pickup time comes from the server, and the booking moves to PICKED_UP
    const before = Date.now();
    const done = await handover(staffA, mine, itemA, "PICKUP");
    expect(done).toMatchObject({ ok: true, completedBooking: true });
    const h = await db.handover.findFirstOrThrow({ where: { bookingItem: { bookingId: mine.id }, type: "PICKUP" } });
    expect(h.scannedAt.getTime()).toBeGreaterThanOrEqual(before - 2000);
    expect(h.scannedAt.getTime()).toBeLessThanOrEqual(Date.now() + 2000);
    expect(h.scannedBy).toBe(staffA.id);
    expect((await db.booking.findUniqueOrThrow({ where: { id: mine.id } })).status).toBe("PICKED_UP");
    expect(await db.auditLog.findFirstOrThrow({ where: { entityId: mine.id, action: "booking.pick_up" } })).toMatchObject({ actorId: staffA.id, before: { status: "FUNDED" }, after: expect.objectContaining({ status: "PICKED_UP" }) });
    // the same item cannot be handed over twice
    expect(await handover(staffA, mine, itemA, "PICKUP")).toMatchObject({ ok: false });
  });

  it("a handover cannot complete without the checklist, the four photos, an honest condition, or with photos from elsewhere", async () => {
    const b = await funded({ items: [itemA, itemB] });
    const paths = await photos(b, itemA, "PICKUP");
    expect(await handover(staffA, b, itemA, "PICKUP", { checklist: { Body: "present" } })).toMatchObject({ ok: false, errors: { checklist: expect.stringContaining("Still to check: Battery") } });
    expect(await handover(staffA, b, itemA, "PICKUP", { paths: paths.slice(0, 3) })).toMatchObject({ ok: false, errors: { photos: expect.stringContaining("Add a photo for") } });
    expect(await handover(staffA, b, itemA, "PICKUP", { checklist: { Body: "present", Battery: "missing" } })).toMatchObject({ ok: false, errors: { condition: expect.stringContaining("damaged") } });
    expect(await handover(staffA, b, itemA, "PICKUP", { condition: "DAMAGED", notes: "" })).toMatchObject({ ok: false, errors: { notes: expect.any(String) } });
    const stranger = await photos({ houseId: b.houseId, id: crypto.randomUUID() }, itemA, "PICKUP"); // a different booking's folder
    expect(await handover(staffA, b, itemA, "PICKUP", { paths: stranger })).toMatchObject({ ok: false, message: expect.stringContaining("does not belong") });
    expect(await handover(staffA, b, itemA, "PICKUP", { paths: [...paths, paths[0]] })).toMatchObject({ ok: false });
    expect(await db.handover.count({ where: { bookingItem: { bookingId: b.id } } })).toBe(0);
    expect(await handover(staffB, b, itemA, "PICKUP")).toMatchObject({ ok: false, message: "We could not find that booking in your house." });

    // first item in: the booking waits for the second
    expect(await handover(staffA, b, itemA, "PICKUP", { paths })).toMatchObject({ ok: true, completedBooking: false });
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("FUNDED");
    expect(await handover(staffA, b, itemB, "PICKUP")).toMatchObject({ ok: true, completedBooking: true });
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("PICKED_UP");
    // every handover left a passport entry
    expect(await db.passportEntry.count({ where: { bookingId: b.id, kind: "HANDOVER" } })).toBe(2);
  });

  it("acceptance 5: a return after the due date is flagged late and the fee is worked out in 24 hour blocks after grace", async () => {
    // due 26 hours ago, so 2 blocks. Item A (₹4,000 a day) at 50 percent is ₹2,000 a block.
    const b = await funded({ status: "PICKED_UP", handedOver: true, returnInHours: -26 });
    const r = await handover(staffA, b, itemA, "RETURN");
    expect(r).toMatchObject({ ok: true, completedBooking: true, lateFeePaise: 2 * 200_000 });
    const after = await db.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(after).toMatchObject({ status: "RETURNED_PENDING_INSPECTION", lateFeePaise: 400_000, overdue: false });
    expect(await db.auditLog.findFirstOrThrow({ where: { entityId: b.id, action: "booking.return" } })).toMatchObject({ after: expect.objectContaining({ lateFeePaise: 400_000 }) });

    // on time, and inside the grace period: no fee
    const onTime = await funded({ status: "PICKED_UP", handedOver: true, returnInHours: 2 });
    expect(await handover(staffA, onTime, itemA, "RETURN")).toMatchObject({ ok: true, lateFeePaise: 0 });
    const grace = await funded({ status: "PICKED_UP", handedOver: true, returnInHours: -0.5 });
    expect(await handover(staffA, grace, itemA, "RETURN")).toMatchObject({ ok: true, lateFeePaise: 0 });
  });

  it("returns: only what went out, only once, and no return without the full checklist", async () => {
    const { beginScan } = await import("@/lib/db/handovers");
    const b = await funded({ status: "PICKED_UP", handedOver: true, items: [itemA] });
    const staff = await as(staffA);
    expect(await beginScan(staff, { bookingId: b.id, phase: "RETURN", code: `${tag.toUpperCase()}-C` })).toMatchObject({ ok: false });
    expect(await handover(staffA, b, itemA, "RETURN", { checklist: { Body: "present" } })).toMatchObject({ ok: false, errors: { checklist: expect.any(String) } });
    expect(await db.handover.count({ where: { bookingItem: { bookingId: b.id }, type: "RETURN" } })).toBe(0);
    const t = await beginScan(staff, { bookingId: b.id, phase: "RETURN", code: `${tag.toUpperCase()}-A` });
    expect(t).toMatchObject({ ok: true, task: { pickupNote: { condition: "OK" } } });
    expect(await handover(staffA, b, itemA, "RETURN")).toMatchObject({ ok: true });
    expect(await beginScan(staff, { bookingId: b.id, phase: "RETURN", code: `${tag.toUpperCase()}-A` })).toMatchObject({ ok: false, code: "ALREADY_RETURNED" });
  });

  it("acceptance 7: a clean return is inspected and the whole deposit is released and refunded", async () => {
    const { releaseDeposit } = await import("@/lib/db/inspections");
    const b = await funded({ status: "PICKED_UP", handedOver: true });
    await handover(staffA, b, itemA, "RETURN");
    expect(await releaseDeposit(await as(adminB), b.id)).toMatchObject({ ok: false }); // another house
    expect(await releaseDeposit(await as(staffA) as never, b.id)).toEqual({ ok: false, message: "You do not have access to do that." });
    const r = await releaseDeposit(await as(adminA), b.id);
    expect(r).toEqual({ ok: true, refundedPaise: 1_250_000 });
    const done = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { deposit: true } });
    expect(done.status).toBe("SETTLED");
    expect(done.deposit).toMatchObject({ status: "RELEASED", deductedPaise: 0, refundedPaise: 1_250_000, refundRef: expect.stringMatching(/^sim_rfnd_/), settledAt: expect.any(Date) });
    expect((await db.auditLog.findMany({ where: { entityId: b.id, action: { in: ["booking.inspect", "booking.settle", "refund.requested", "refund.sent"] } }, orderBy: { at: "asc" } })).map((a) => a.action)).toEqual(["booking.inspect", "refund.requested", "refund.sent", "booking.settle"]);
    expect(await db.notification.count({ where: { userId: ana.id, type: "DEPOSIT_RELEASED" } })).toBeGreaterThan(0);
    expect(await releaseDeposit(await as(adminA), b.id)).toMatchObject({ ok: false }); // not twice
  });

  it("acceptance 6: damage concern with a ₹2,000 deduction, one creator response, settlement, partial deduction and refund of the rest", async () => {
    const { releaseDeposit, raiseConcern, respondToConcern, settleConcern, getConcernForCreator } = await import("@/lib/db/inspections");
    const b = await funded({ status: "PICKED_UP", handedOver: true, items: [itemA, itemB] });
    await handover(staffA, b, itemA, "RETURN", { condition: "DAMAGED", notes: "Deep scratch across the front element" });
    await handover(staffA, b, itemB, "RETURN");
    const admin = await as(adminA);
    const ret = await db.handover.findFirstOrThrow({ where: { bookingItem: { bookingId: b.id, itemId: itemA }, type: "RETURN" } });
    const evidence = ret.photoPaths.slice(0, 2);
    const line = { itemId: itemA, description: "Deep scratch across the front element", amountPaise: 200_000, evidencePaths: evidence };

    // a clean release is refused while an item is damaged
    expect(await releaseDeposit(admin, b.id)).toMatchObject({ ok: false, message: expect.stringContaining("damaged") });
    // rules on raising
    expect(await raiseConcern(await as(ana) as never, b.id, [line])).toEqual({ ok: false, message: "You do not have access to do that." });
    expect(await raiseConcern(await as(adminB), b.id, [line])).toMatchObject({ ok: false });
    expect(await raiseConcern(admin, b.id, [{ ...line, itemId: itemB }])).toMatchObject({ ok: false, message: "A concern can only be raised for an item that was returned damaged." });
    expect(await raiseConcern(admin, b.id, [{ ...line, evidencePaths: [] }])).toMatchObject({ ok: false, message: expect.stringContaining("at least one photo") });
    expect(await raiseConcern(admin, b.id, [{ ...line, amountPaise: 2_500_001 }])).toMatchObject({ ok: false, message: expect.stringContaining("more than the deposit held") });
    expect(await raiseConcern(admin, b.id, [{ ...line, evidencePaths: [`houses/${houseA}/bookings/${crypto.randomUUID()}/concern/evidence-${crypto.randomUUID()}.jpg`] }])).toMatchObject({ ok: false, message: expect.stringContaining("does not belong") });
    expect(await db.damageConcern.count({ where: { bookingId: b.id } })).toBe(0);

    expect(await raiseConcern(admin, b.id, [line])).toEqual({ ok: true });
    expect(await raiseConcern(admin, b.id, [line])).toMatchObject({ ok: false, message: "A concern has already been raised for this booking." });
    expect(await db.notification.count({ where: { userId: ana.id, type: "CONCERN_RAISED" } })).toBeGreaterThan(0);
    expect(await releaseDeposit(admin, b.id)).toMatchObject({ ok: false, message: expect.stringContaining("concern") });

    // the creator sees an itemised breakdown with before and after
    const view = await getConcernForCreator(ana.id, b.id);
    expect(view).toMatchObject({ status: "OPEN", lines: [{ name: `${tag} A`, amountPaise: 200_000, description: "Deep scratch across the front element" }], deposit: { heldPaise: 2_500_000, status: "HELD" } });
    expect(view!.lines[0].before.length).toBe(0); // seeded pickup had no photos; the field exists for the real ones
    expect(await getConcernForCreator(ben.id, b.id)).toBeNull();

    // one response only
    const mine = `houses/${houseA}/bookings/${b.id}/response/photo-${crypto.randomUUID()}.jpg`;
    expect(await respondToConcern(await as(ben), b.id, { text: "That mark was there already", photoPaths: [] })).toMatchObject({ ok: false });
    expect(await respondToConcern(await as(ana), b.id, { text: "no", photoPaths: [] })).toMatchObject({ ok: false, message: expect.stringContaining("your side") });
    expect(await respondToConcern(await as(ana), b.id, { text: "That mark was there at pickup", photoPaths: [`houses/${houseA}/bookings/${b.id}/concern/evidence-x.jpg`] })).toMatchObject({ ok: false });
    expect(await respondToConcern(await as(ana), b.id, { text: "That mark was there at pickup", photoPaths: [mine] })).toEqual({ ok: true });
    expect(await respondToConcern(await as(ana), b.id, { text: "Actually, one more thing", photoPaths: [] })).toEqual({ ok: false, message: "You have already responded to this concern." });
    expect((await db.damageConcern.findUniqueOrThrow({ where: { bookingId: b.id } })).status).toBe("CREATOR_RESPONDED");
    expect(await db.notification.count({ where: { userId: adminA.id, type: "CONCERN_RESPONDED" } })).toBeGreaterThan(0);

    // settle: only up to what was raised; a stranger cannot
    expect(await settleConcern(admin, b.id, [{ itemId: itemA, amountPaise: 200_001 }])).toMatchObject({ ok: false, message: "You cannot take more than you raised (₹2,000)." });
    expect(await settleConcern(await as(adminB), b.id, [{ itemId: itemA, amountPaise: 200_000 }])).toMatchObject({ ok: false });
    const settled = await settleConcern(admin, b.id, [{ itemId: itemA, amountPaise: 200_000 }]);
    expect(settled).toEqual({ ok: true, deductedPaise: 200_000, refundedPaise: 2_300_000 });

    const after = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { deposit: true, concern: true } });
    expect(after.status).toBe("SETTLED");
    expect(after.deposit).toMatchObject({ status: "PARTIALLY_DEDUCTED", heldPaise: 2_500_000, deductedPaise: 200_000, refundedPaise: 2_300_000 });
    expect(after.concern).toMatchObject({ status: "SETTLED", settledAt: expect.any(Date), finalLines: [{ itemId: itemA, amountPaise: 200_000 }] });
    expect(await db.passportEntry.count({ where: { itemId: itemA, bookingId: b.id, kind: "DEFECT" } })).toBe(1);
    expect(await settleConcern(admin, b.id, [{ itemId: itemA, amountPaise: 1 }])).toEqual({ ok: false, message: "This concern has already been settled." });
    expect(await respondToConcern(await as(ana), b.id, { text: "Too late to add this", photoPaths: [] })).toMatchObject({ ok: false });
  });

  it("the admin can take less than raised, down to nothing, and the whole deposit goes back", async () => {
    const { raiseConcern, settleConcern } = await import("@/lib/db/inspections");
    const b = await funded({ status: "PICKED_UP", handedOver: true });
    await handover(staffA, b, itemA, "RETURN", { condition: "DAMAGED", notes: "Scuff on the grip" });
    const ret = await db.handover.findFirstOrThrow({ where: { bookingItem: { bookingId: b.id }, type: "RETURN" } });
    const admin = await as(adminA);
    await raiseConcern(admin, b.id, [{ itemId: itemA, description: "Scuff on the grip", amountPaise: 300_000, evidencePaths: [ret.photoPaths[0]] }]);
    expect(await settleConcern(admin, b.id, [{ itemId: itemA, amountPaise: 0 }])).toEqual({ ok: true, deductedPaise: 0, refundedPaise: 1_250_000 });
    expect((await db.deposit.findUniqueOrThrow({ where: { bookingId: b.id } })).status).toBe("RELEASED");
  });

  it("a deduction of the whole deposit is FULLY_DEDUCTED and sends no refund", async () => {
    const { raiseConcern, settleConcern } = await import("@/lib/db/inspections");
    const b = await funded({ status: "PICKED_UP", handedOver: true });
    await handover(staffA, b, itemA, "RETURN", { checklist: { Body: "present", Battery: "missing" }, condition: "DAMAGED", notes: "Battery not returned" });
    const ret = await db.handover.findFirstOrThrow({ where: { bookingItem: { bookingId: b.id }, type: "RETURN" } });
    const admin = await as(adminA);
    await raiseConcern(admin, b.id, [{ itemId: itemA, description: "Battery not returned", amountPaise: 1_250_000, evidencePaths: [ret.photoPaths[0]] }]);
    expect(await settleConcern(admin, b.id, [{ itemId: itemA, amountPaise: 1_250_000 }])).toEqual({ ok: true, deductedPaise: 1_250_000, refundedPaise: 0 });
    expect(await db.deposit.findUniqueOrThrow({ where: { bookingId: b.id } })).toMatchObject({ status: "FULLY_DEDUCTED", refundedPaise: 0, refundRef: null });
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("SETTLED");
  });

  it("if the refund fails the deduction stands, nothing is lost, and a retry sends it exactly once", async () => {
    const { raiseConcern, settleConcern, retryRefund } = await import("@/lib/db/inspections");
    const { getPaymentProvider, PaymentProviderError } = await import("@/lib/services/payments");
    const b = await funded({ status: "PICKED_UP", handedOver: true });
    await handover(staffA, b, itemA, "RETURN", { condition: "DAMAGED", notes: "Cracked screen" });
    const ret = await db.handover.findFirstOrThrow({ where: { bookingItem: { bookingId: b.id }, type: "RETURN" } });
    const admin = await as(adminA);
    await raiseConcern(admin, b.id, [{ itemId: itemA, description: "Cracked screen", amountPaise: 250_000, evidencePaths: [ret.photoPaths[0]] }]);

    const provider = getPaymentProvider();
    const spy = vi.spyOn(provider, "refund").mockRejectedValueOnce(new PaymentProviderError("The bank is not responding."));
    const r = await settleConcern(admin, b.id, [{ itemId: itemA, amountPaise: 250_000 }]);
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("could not be sent yet") });
    let state = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { deposit: true } });
    expect(state.status).toBe("INSPECTED");
    expect(state.deposit).toMatchObject({ status: "PARTIALLY_DEDUCTED", deductedPaise: 250_000, refundedPaise: 0 }); // the deduction is safely recorded
    expect(await db.auditLog.count({ where: { entityId: b.id, action: "refund.failed" } })).toBe(1);
    expect(await db.notification.count({ where: { userId: adminA.id, type: "REFUND_PENDING" } })).toBeGreaterThan(0);

    expect(await retryRefund(await as(adminB), b.id)).toMatchObject({ ok: false });
    expect(await retryRefund(admin, b.id)).toEqual({ ok: true, refundedPaise: 1_000_000 });
    state = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { deposit: true } });
    expect(state.status).toBe("SETTLED");
    expect(state.deposit).toMatchObject({ refundedPaise: 1_000_000 });
    expect(spy).toHaveBeenCalledTimes(2); // one failure, one success
    expect(await retryRefund(admin, b.id)).toMatchObject({ ok: false }); // nothing left to retry
    expect((await db.deposit.findUniqueOrThrow({ where: { bookingId: b.id } })).refundedPaise).toBe(1_000_000);
    spy.mockRestore();
  });

  it("the overdue job flags, charges, reminds each stage once, and warns about the next booking once", async () => {
    const { runOverdueCheck } = await import("@/lib/db/overdue");
    const b = await funded({ status: "PICKED_UP", handedOver: true, returnInHours: 0.01 });
    const SCOPE = b.id; // only this booking: other tests leave picked-up bookings in the same house
    await db.booking.update({ where: { id: b.id }, data: { returnAt: new Date("2031-05-01T04:30:00Z") } });
    const due = new Date("2031-05-01T04:30:00Z");
    const at = (h: number) => new Date(due.getTime() + h * HOUR);
    // someone else wants the same item the day after
    await db.$executeRaw`INSERT INTO "ItemReservation" (id, "itemId", "bookingId", period) VALUES (gen_random_uuid(), ${itemA}::uuid, ${(await funded({ creator: ben })).id}::uuid, tstzrange(${at(30)}::timestamptz, ${at(80)}::timestamptz, '[)'))`;

    expect(await runOverdueCheck(at(-1), { bookingIds: [SCOPE] })).toMatchObject({ flagged: 0, reminders: 0 }); // not due yet
    // 30 minutes late: flagged, due-time reminder, no fee yet (grace), next booking is 29.5 h away: at risk
    expect(await runOverdueCheck(at(0.5), { bookingIds: [SCOPE] })).toMatchObject({ flagged: 1, reminders: 1, atRisk: 1 });
    let row = await db.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(row).toMatchObject({ overdue: true, lateFeePaise: 0 });
    // running again at once does nothing new
    expect(await runOverdueCheck(at(0.5), { bookingIds: [SCOPE] })).toMatchObject({ flagged: 0, reminders: 0, atRisk: 0, feesUpdated: 0 });
    expect(await runOverdueCheck(at(1), { bookingIds: [SCOPE] })).toMatchObject({ reminders: 0 });
    // 2 hours late: second reminder, and now the fee (past the 60 minute grace): one block of ₹2,000
    expect(await runOverdueCheck(at(2), { bookingIds: [SCOPE] })).toMatchObject({ flagged: 0, reminders: 1, feesUpdated: 1, atRisk: 0 });
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).lateFeePaise).toBe(200_000);
    // a day late: third reminder, second block starts only after 24 hours
    expect(await runOverdueCheck(at(24), { bookingIds: [SCOPE] })).toMatchObject({ reminders: 1, feesUpdated: 0 });
    expect(await runOverdueCheck(at(25), { bookingIds: [SCOPE] })).toMatchObject({ reminders: 0, feesUpdated: 1 });
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).lateFeePaise).toBe(400_000);

    const reminders = await db.notification.findMany({ where: { userId: ana.id, channel: "IN_APP", type: "OVERDUE_REMINDER", payload: { path: ["bookingId"], equals: b.id } }, orderBy: { createdAt: "asc" } });
    expect(reminders.map((n) => (n.payload as { stage: number }).stage)).toEqual([0, 1, 2]);
    expect(await db.notification.count({ where: { userId: adminA.id, channel: "IN_APP", type: "OVERDUE_ALERT", payload: { path: ["bookingId"], equals: b.id } } })).toBe(1);
    expect(await db.notification.count({ where: { userId: adminA.id, channel: "IN_APP", type: "NEXT_BOOKING_AT_RISK", payload: { path: ["bookingId"], equals: b.id } } })).toBe(1);
    expect(await db.auditLog.count({ where: { entityId: b.id, action: "booking.overdue" } })).toBe(1);
    row = await db.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(row.status).toBe("PICKED_UP"); // flagged, never moved to another state
  });

  it("the job leaves alone anything returned, and anything not yet due", async () => {
    const { runOverdueCheck } = await import("@/lib/db/overdue");
    const future = await funded({ status: "PICKED_UP", handedOver: true, returnInHours: 48 });
    const back = await funded({ status: "PICKED_UP", handedOver: true, returnInHours: -5 });
    await handover(staffA, back, itemA, "RETURN"); // returned late, so it is no longer out
    await runOverdueCheck(new Date(), { bookingIds: [future.id, back.id] });
    expect(await db.booking.findUniqueOrThrow({ where: { id: future.id } })).toMatchObject({ overdue: false, lateFeePaise: 0 });
    expect((await db.booking.findUniqueOrThrow({ where: { id: back.id } })).status).toBe("RETURNED_PENDING_INSPECTION");
    expect(await db.notification.count({ where: { type: "OVERDUE_REMINDER", channel: "IN_APP", payload: { path: ["bookingId"], equals: back.id } } })).toBe(0);
  });

  it("the passport is scoped to its house and lists every handover and defect, newest first", async () => {
    const { getPassport, listPassports } = await import("@/lib/db/passports");
    const p = await getPassport(houseA, itemA);
    expect(p!.item.name).toBe(`${tag} A`);
    expect(p!.entries.length).toBeGreaterThan(1);
    expect(p!.entries.some((e) => e.kind === "DEFECT" && e.deductedPaise === 200_000)).toBe(true);
    expect(p!.entries.some((e) => e.kind === "HANDOVER" && e.phase === "RETURN" && e.condition === "DAMAGED")).toBe(true);
    const newestFirst = await db.passportEntry.findMany({ where: { itemId: itemA }, orderBy: { createdAt: "desc" }, select: { id: true } });
    expect(p!.entries.map((e) => e.id)).toEqual(newestFirst.map((e) => e.id));
    expect(await getPassport(houseB, itemA)).toBeNull();
    const list = await listPassports(houseA);
    const defects = await db.passportEntry.count({ where: { itemId: itemA, kind: "DEFECT" } });
    expect(defects).toBeGreaterThan(0);
    expect(list.find((i) => i.id === itemA)).toMatchObject({ entries: newestFirst.length, defects });
    expect((await listPassports(houseB)).some((i) => i.id === itemA)).toBe(false);
  });

  it("passport entries cannot be changed or deleted, even by direct SQL", async () => {
    const e = await db.passportEntry.findFirstOrThrow({ where: { itemId: itemA } });
    await expect(db.$executeRaw`UPDATE "PassportEntry" SET payload = '{}'::jsonb WHERE id = ${e.id}::uuid`).rejects.toThrow(/append-only/);
    await expect(db.$executeRaw`DELETE FROM "PassportEntry" WHERE id = ${e.id}::uuid`).rejects.toThrow(/append-only/);
  });
});
