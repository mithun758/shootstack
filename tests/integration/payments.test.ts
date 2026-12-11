import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
process.env.PAYMENT_PROVIDER = "simulated";
process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";
process.env.AUTH_DEV_SECRET ??= "test-secret-test-secret";

const url = process.env.DIRECT_URL;
const run = url ? describe : describe.skip;
const ORIGIN = "http://localhost:3100";
const SECRET = "test-webhook-secret";

run("payments and funding against real Postgres", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = `pay${Date.now().toString(36)}`;
  const phone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  let houseA = "", houseB = "", item1 = "", item2 = "", item3 = "";
  type U = Awaited<ReturnType<typeof mkUser>>;
  let ana: U, ben: U, ops: U, adminA: U, adminB: U;

  async function mkUser(role: "CREATOR" | "OPS" | "HOUSE_ADMIN", houseId?: string, name = "x") {
    return db.user.create({ data: { phone: phone(), role, houseId: houseId ?? null, ...(role === "CREATOR" ? { creator: { create: { name: `${tag} ${name}`, dob: new Date("1995-01-01"), socialHandle: "@pay", kycStatus: "ACTIVE" } } } : {}) }, include: { creator: true } });
  }
  const as = (u: U) => db.user.findUniqueOrThrow({ where: { id: u.id }, include: { creator: true } });

  /** An APPROVED booking: ₹10,000 rental quote and the given deposits per line. */
  async function approved(o: { creator?: U; mode?: "AGENCY" | "CREATOR"; quote?: number; deposits?: { paise: number; status?: "APPROVED" | "REJECTED" }[]; status?: "APPROVED" | "CANCELLED" } = {}) {
    const creator = o.creator ?? ana;
    const items = [item1, item2, item3];
    const deposits = o.deposits ?? [{ paise: 2_000_000 }, { paise: 500_000 }];
    const b = await db.booking.create({
      data: {
        code: `T-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, creatorId: creator.id, houseId: houseA, status: o.status ?? "APPROVED", fundingMode: o.mode ?? "AGENCY", quotePaise: o.quote ?? 1_000_000,
        pickupAt: new Date("2031-06-10T04:30:00Z"), returnAt: new Date("2031-06-12T04:30:00Z"),
        items: { create: deposits.map((d, i) => ({ itemId: items[i], dayRatePaise: 250_000, depositPaise: d.paise, lineStatus: d.status ?? "APPROVED" })) },
      },
    });
    return b.id;
  }

  async function webhook(body: object, o: { id?: string; secret?: string; sign?: boolean } = {}) {
    const { handleWebhook } = await import("@/lib/db/payments");
    const { signBody } = await import("@/lib/services/payments/signature");
    const raw = JSON.stringify(body);
    return handleWebhook(raw, o.sign === false ? null : signBody(raw, o.secret ?? SECRET), o.id ?? `evt_${Math.random().toString(36).slice(2)}`);
  }
  const linkPaid = (ref: string, amount: number) => ({ event: "payment_link.paid", payload: { payment_link: { entity: { id: ref, amount_paid: amount } }, payment: { entity: { id: `pay_${ref.slice(-6)}`, amount } } } });
  const orderPaid = (ref: string, amount: number) => ({ event: "order.paid", payload: { order: { entity: { id: ref, amount_paid: amount } }, payment: { entity: { id: `pay_${ref.slice(-6)}`, order_id: ref, amount } } } });

  beforeAll(async () => {
    houseA = (await db.rentalHouse.create({ data: { name: `${tag} A`, address: "t", pickupLocation: "t" } })).id;
    houseB = (await db.rentalHouse.create({ data: { name: `${tag} B`, address: "t", pickupLocation: "t" } })).id;
    const mk = (serial: string) => db.item.create({ data: { houseId: houseA, name: `${tag} ${serial}`, category: "LENS", serial, valueInrPaise: 10_000_000, dayRateInrPaise: 250_000, depositRuleType: "FIXED", depositRuleAmount: 100, components: ["x"], photos: [], qrCode: `${tag}-${serial}` } });
    [item1, item2, item3] = [(await mk("1")).id, (await mk("2")).id, (await mk("3")).id];
    ana = await mkUser("CREATOR", undefined, "Ana"); ben = await mkUser("CREATOR", undefined, "Ben");
    ops = await mkUser("OPS"); adminA = await mkUser("HOUSE_ADMIN", houseA); adminB = await mkUser("HOUSE_ADMIN", houseB);
  });

  afterAll(async () => {
    const bs = (await db.booking.findMany({ where: { houseId: houseA }, select: { id: true } })).map((b) => b.id);
    await db.deposit.deleteMany({ where: { bookingId: { in: bs } } });
    await db.payment.deleteMany({ where: { bookingId: { in: bs } } });
    await db.bookingItem.deleteMany({ where: { bookingId: { in: bs } } });
    await db.booking.deleteMany({ where: { id: { in: bs } } });
    await db.item.deleteMany({ where: { houseId: houseA } });
    const cids = [ana, ben].map((u) => u.id);
    await db.notification.deleteMany({ where: { userId: { in: [...cids, ops.id, adminA.id, adminB.id] } } });
    await db.creatorProfile.deleteMany({ where: { userId: { in: cids } } });
    await db.user.deleteMany({ where: { id: { in: [...cids, ops.id, adminA.id, adminB.id] } } });
    await db.rentalHouse.deleteMany({ where: { id: { in: [houseA, houseB] } } });
    await db.webhookEvent.deleteMany({ where: { id: { startsWith: "evt_" } } });
    await db.$disconnect();
  });

  it("the agency link: owner only, agency mode only, created once, token private to this booking", async () => {
    const { createAgencyLink } = await import("@/lib/db/payments");
    const id = await approved();
    expect(await createAgencyLink(await as(ben), id, ORIGIN)).toEqual({ ok: false, message: "We could not find that booking." });
    expect(await createAgencyLink(await as(ops), id, ORIGIN)).toEqual({ ok: false, message: "You do not have access to do that." });
    expect(await createAgencyLink(await as(ana), await approved({ mode: "CREATOR" }), ORIGIN)).toEqual({ ok: false, message: "This shoot is set up for the creator to pay." });
    expect(await createAgencyLink(await as(ana), await approved({ status: "CANCELLED" }), ORIGIN)).toMatchObject({ ok: false });

    const a = await createAgencyLink(await as(ana), id, ORIGIN);
    expect(a).toMatchObject({ ok: true, url: expect.stringMatching(new RegExp(`^${ORIGIN}/pay/[A-Za-z0-9_-]{32}$`)) });
    const b = await createAgencyLink(await as(ana), id, ORIGIN);
    expect(b).toEqual(a); // same link, nothing duplicated
    const rows = await db.payment.findMany({ where: { bookingId: id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "RENTAL", payer: "AGENCY", status: "CREATED", amountPaise: 1_000_000, provider: "simulated", groupRef: expect.stringMatching(/^sim_plink_/) });
  });

  it("the public pay page shows what an agency needs and nothing about the creator's identity", async () => {
    const { createAgencyLink, getPayPage } = await import("@/lib/db/payments");
    const id = await approved();
    const link = await createAgencyLink(await as(ana), id, ORIGIN);
    if (!link.ok) throw new Error(link.message);
    const token = link.url.split("/").pop()!;
    const page = await getPayPage(token);
    expect(page).toMatchObject({ state: "ready", totalPaise: 1_000_000, days: 2, creatorName: `${tag} Ana`, handle: "@pay" });
    expect(page!.lines).toHaveLength(2);
    expect(page!.lines[0].rentalPaise).toBe(500_000); // ₹2,500 a day for two days
    const keys = JSON.stringify(Object.keys(page!));
    for (const secret of ["phone", "dob", "idDocument", "kyc", "payments", "deposit"]) expect(keys.toLowerCase()).not.toContain(secret);
    expect(JSON.stringify(page)).not.toContain("+91");
    expect(await getPayPage("short")).toBeNull();
    expect(await getPayPage("x".repeat(32))).toBeNull();
    await db.booking.update({ where: { id }, data: { status: "CANCELLED" } });
    expect(await getPayPage(token)).toMatchObject({ state: "inactive" });
  });

  it("rejects webhooks with a missing, wrong or tampered signature and changes nothing", async () => {
    const { createAgencyLink } = await import("@/lib/db/payments");
    const id = await approved();
    await createAgencyLink(await as(ana), id, ORIGIN);
    const ref = (await db.payment.findFirstOrThrow({ where: { bookingId: id } })).groupRef!;
    const evt = linkPaid(ref, 1_000_000);
    expect(await webhook(evt, { sign: false })).toMatchObject({ status: 400, body: { result: "invalid_signature" } });
    expect(await webhook(evt, { secret: "someone-elses-secret" })).toMatchObject({ status: 400, body: { result: "invalid_signature" } });
    const { handleWebhook } = await import("@/lib/db/payments");
    const { signBody } = await import("@/lib/services/payments/signature");
    const raw = JSON.stringify(evt);
    expect(await handleWebhook(raw.replace("1000000", "100"), signBody(raw, SECRET), "evt_t1")).toMatchObject({ status: 400 }); // signed for a different body
    expect(await handleWebhook("not json", signBody("not json", SECRET), "evt_t2")).toMatchObject({ status: 400, body: { result: "invalid_body" } });
    expect(await db.payment.count({ where: { bookingId: id, status: "PAID" } })).toBe(0);
    expect(await db.webhookEvent.count({ where: { id: { in: ["evt_t1", "evt_t2"] } } })).toBe(0); // rejected requests are not even recorded
  });

  it("agency pays first: rental PAID, booking waits; creator then pays the deposit: deposit held and booking FUNDED", async () => {
    const { createAgencyLink, startCreatorPayment, getFundingState } = await import("@/lib/db/payments");
    const id = await approved(); // rental ₹10,000, deposit ₹25,000
    await createAgencyLink(await as(ana), id, ORIGIN);
    const link = await db.payment.findFirstOrThrow({ where: { bookingId: id, kind: "RENTAL" } });

    expect(await webhook(linkPaid(link.groupRef!, 1_000_000))).toMatchObject({ status: 200, body: { result: "paid" } });
    let b = await db.booking.findUniqueOrThrow({ where: { id }, include: { deposit: true } });
    expect(b.status).toBe("APPROVED");        // not yet: the deposit is outstanding
    expect(b.deposit).toBeNull();
    expect((await db.payment.findUniqueOrThrow({ where: { id: link.id } }))).toMatchObject({ status: "PAID", paidAt: expect.any(Date), providerPaymentId: expect.stringMatching(/^pay_/) });

    // the creator is only asked for the deposit, never the agency's rental
    const co = await startCreatorPayment(await as(ana), id);
    if (!co.ok) throw new Error(co.message);
    expect(co.checkout).toMatchObject({ mode: "simulated", amountPaise: 2_500_000, kinds: ["DEPOSIT"], orderId: expect.stringMatching(/^sim_order_/) });
    expect(await startCreatorPayment(await as(ana), id)).toMatchObject({ ok: true, checkout: { orderId: co.checkout.orderId } }); // reused, not duplicated
    expect(await db.payment.count({ where: { bookingId: id, kind: "DEPOSIT" } })).toBe(1);

    expect(await webhook(orderPaid(co.checkout.orderId, 2_500_000))).toMatchObject({ status: 200, body: { result: "paid" } });
    b = await db.booking.findUniqueOrThrow({ where: { id }, include: { deposit: true } });
    expect(b.status).toBe("FUNDED");
    expect(b.deposit).toMatchObject({ heldPaise: 2_500_000, deductedPaise: 0, refundedPaise: 0, status: "HELD" });
    const fund = await db.auditLog.findFirstOrThrow({ where: { entityId: id, action: "booking.fund" } });
    expect(fund).toMatchObject({ actorId: null, before: { status: "APPROVED" }, after: expect.objectContaining({ status: "FUNDED", rentalPaise: 1_000_000, depositPaise: 2_500_000 }) });
    expect((await getFundingState(ana.id, id))!.funding.fullyFunded).toBe(true);
    expect(await startCreatorPayment(await as(ana), id)).toMatchObject({ ok: false }); // FUNDED: nothing to pay
  });

  it("the other order works too: deposit first, then the agency's rental", async () => {
    const { createAgencyLink, startCreatorPayment } = await import("@/lib/db/payments");
    const id = await approved();
    const co = await startCreatorPayment(await as(ana), id);
    if (!co.ok) throw new Error(co.message);
    await webhook(orderPaid(co.checkout.orderId, 2_500_000));
    let b = await db.booking.findUniqueOrThrow({ where: { id }, include: { deposit: true } });
    expect(b.status).toBe("APPROVED");
    expect(b.deposit).toMatchObject({ heldPaise: 2_500_000, status: "HELD" }); // money already in trust

    await createAgencyLink(await as(ana), id, ORIGIN);
    const link = await db.payment.findFirstOrThrow({ where: { bookingId: id, kind: "RENTAL", status: "CREATED" } });
    await webhook(linkPaid(link.groupRef!, 1_000_000));
    b = await db.booking.findUniqueOrThrow({ where: { id }, include: { deposit: true } });
    expect(b.status).toBe("FUNDED");
  });

  it("is idempotent: the same event twice, and the same payment reported by a second event, change nothing more", async () => {
    const { startCreatorPayment } = await import("@/lib/db/payments");
    const id = await approved({ mode: "CREATOR" });
    const co = await startCreatorPayment(await as(ana), id);
    if (!co.ok) throw new Error(co.message);
    const evt = orderPaid(co.checkout.orderId, 3_500_000);

    expect(await webhook(evt, { id: "evt_same" })).toMatchObject({ body: { result: "paid" } });
    expect(await webhook(evt, { id: "evt_same" })).toMatchObject({ status: 200, body: { result: "duplicate" } });
    expect(await webhook(evt, { id: "evt_same" })).toMatchObject({ body: { result: "duplicate" } });
    // Razorpay also sends payment.captured for the same payment, with a different event id
    expect(await webhook({ event: "payment.captured", payload: { payment: { entity: { id: "pay_x", order_id: co.checkout.orderId, amount: 3_500_000 } } } }, { id: "evt_other" })).toMatchObject({ body: { result: "already_paid" } });

    expect(await db.auditLog.count({ where: { entityId: id, action: "booking.fund" } })).toBe(1);
    expect(await db.auditLog.count({ where: { entityId: id, action: "payment.paid" } })).toBe(1);
    expect(await db.deposit.count({ where: { bookingId: id } })).toBe(1);
    expect(await db.webhookEvent.count({ where: { id: "evt_same" } })).toBe(1);
  });

  it("creator pays both in one order when the creator funds the shoot", async () => {
    const { startCreatorPayment } = await import("@/lib/db/payments");
    const id = await approved({ mode: "CREATOR" });
    const co = await startCreatorPayment(await as(ana), id);
    if (!co.ok) throw new Error(co.message);
    expect(co.checkout).toMatchObject({ amountPaise: 3_500_000, kinds: ["RENTAL", "DEPOSIT"] });
    const rows = await db.payment.findMany({ where: { bookingId: id }, orderBy: { kind: "desc" } });
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.groupRef)).size).toBe(1);
    expect(new Set(rows.map((r) => r.providerRef)).size).toBe(2); // unique per row
    await webhook(orderPaid(co.checkout.orderId, 3_500_000));
    expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe("FUNDED");
    expect((await db.payment.findMany({ where: { bookingId: id } })).every((r) => r.status === "PAID")).toBe(true);
  });

  it("never accepts a payment for a different amount, and accepts the right one afterwards", async () => {
    const { startCreatorPayment } = await import("@/lib/db/payments");
    const id = await approved({ mode: "CREATOR" });
    const co = await startCreatorPayment(await as(ana), id);
    if (!co.ok) throw new Error(co.message);
    for (const wrong of [3_499_900, 3_500_100, 100]) expect(await webhook(orderPaid(co.checkout.orderId, wrong))).toMatchObject({ status: 200, body: { result: "amount_mismatch" } });
    expect((await db.payment.findMany({ where: { bookingId: id } })).every((r) => r.status === "CREATED")).toBe(true);
    expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe("APPROVED");
    expect(await db.auditLog.count({ where: { entityId: id, action: "payment.amount_mismatch" } })).toBe(3);
    await webhook(orderPaid(co.checkout.orderId, 3_500_000));
    expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe("FUNDED");
  });

  it("an expired link closes, and the agency page makes a fresh one", async () => {
    const { createAgencyLink, startAgencyPayment } = await import("@/lib/db/payments");
    const id = await approved();
    const first = await createAgencyLink(await as(ana), id, ORIGIN);
    if (!first.ok) throw new Error(first.message);
    const old = await db.payment.findFirstOrThrow({ where: { bookingId: id } });
    expect(await webhook({ event: "payment_link.expired", payload: { payment_link: { entity: { id: old.groupRef } } } })).toMatchObject({ body: { result: "expired" } });
    expect((await db.payment.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("FAILED");

    const token = first.url.split("/").pop()!;
    const next = await startAgencyPayment(token, ORIGIN);
    expect(next).toMatchObject({ ok: true, url: expect.stringContaining("/pay/simulate/sim_plink_") });
    const rows = await db.payment.findMany({ where: { bookingId: id, kind: "RENTAL" } });
    expect(rows.filter((r) => r.status === "CREATED")).toHaveLength(1);
    expect(rows.find((r) => r.status === "CREATED")!.groupRef).not.toBe(old.groupRef);
    // the same page link keeps working
    expect(await createAgencyLink(await as(ana), id, ORIGIN)).toEqual(first);
  });

  it("agency page rules: bad token, wrong state, and only ever that one booking", async () => {
    const { startAgencyPayment } = await import("@/lib/db/payments");
    expect(await startAgencyPayment("nope", ORIGIN)).toEqual({ ok: false, message: "This link is not valid." });
    expect(await startAgencyPayment("A".repeat(32), ORIGIN)).toEqual({ ok: false, message: "This link is not valid." });
    const id = await approved();
    await db.booking.update({ where: { id }, data: { payToken: "T".repeat(32) } });
    await db.booking.update({ where: { id }, data: { status: "PENDING_APPROVAL" } });
    expect(await startAgencyPayment("T".repeat(32), ORIGIN)).toEqual({ ok: false, message: "This link is no longer active." });
  });

  it("ignores events it does not act on or cannot match, and records money for a booking that is no longer open", async () => {
    expect(await webhook({ event: "payment.failed", payload: {} })).toMatchObject({ status: 200, body: { result: "ignored:payment.failed" } });
    expect(await webhook(orderPaid("order_unknown_ref", 100))).toMatchObject({ status: 200, body: { result: "unknown_reference" } });
    expect(await webhook({ nonsense: true })).toMatchObject({ status: 400, body: { result: "invalid_event" } });

    const { startCreatorPayment } = await import("@/lib/db/payments");
    const id = await approved({ mode: "CREATOR" });
    const co = await startCreatorPayment(await as(ana), id);
    if (!co.ok) throw new Error(co.message);
    await db.booking.update({ where: { id }, data: { status: "CANCELLED" } }); // cancelled while the payment was in flight
    await webhook(orderPaid(co.checkout.orderId, 3_500_000));
    expect((await db.booking.findUniqueOrThrow({ where: { id } })).status).toBe("CANCELLED"); // never resurrected
    expect(await db.payment.count({ where: { bookingId: id, status: "PAID" } })).toBe(2);       // the money is recorded
    expect(await db.auditLog.count({ where: { entityId: id, action: "payment.unexpected_state" } })).toBe(1); // and flagged for a person
  });

  it("only approved lines count towards the deposit and the rental comes from the quote", async () => {
    const { startCreatorPayment } = await import("@/lib/db/payments");
    const id = await approved({ quote: 350_000, deposits: [{ paise: 2_000_000 }, { paise: 1_500_000, status: "REJECTED" }] });
    const co = await startCreatorPayment(await as(ana), id);
    if (!co.ok) throw new Error(co.message);
    expect(co.checkout.amountPaise).toBe(2_000_000); // agency mode: the creator owes only the approved deposit
  });

  it("creators cannot pay for someone else's booking, and only creators start checkout", async () => {
    const { startCreatorPayment } = await import("@/lib/db/payments");
    const id = await approved();
    expect(await startCreatorPayment(await as(ben), id)).toEqual({ ok: false, message: "We could not find that booking." });
    expect(await startCreatorPayment(await as(adminA), id)).toEqual({ ok: false, message: "You do not have access to do that." });
    expect(await db.payment.count({ where: { bookingId: id } })).toBe(0);
  });

  it("the deposit ledgers add up and stay inside their own house and creator", async () => {
    const { houseLedger, creatorDeposits } = await import("@/lib/db/deposits");
    const mine = await houseLedger(houseA);
    const mineRows = mine.rows.filter((r) => r.counterparty.startsWith(tag));
    expect(mineRows.length).toBeGreaterThan(3);
    const held = mineRows.filter((r) => r.deposit?.status === "HELD");
    expect(held.length).toBeGreaterThan(0);
    expect(mine.totals.heldNowPaise).toBe(held.reduce((s, r) => s + r.deposit!.heldPaise, 0));
    expect(mine.totals.awaitingPaise).toBeGreaterThan(0);
    expect(mine.totals.rentalReceivedPaise).toBeGreaterThan(0);
    expect(mine.totals.returnedPaise + mine.totals.keptPaise).toBe(0); // nothing settled yet (that is milestone 5)

    expect((await houseLedger(houseB)).rows).toHaveLength(0); // another house sees none of it
    const a = await creatorDeposits(ana.id), bb = await creatorDeposits(ben.id);
    expect(a.rows.length).toBeGreaterThan(3);
    expect(bb.rows).toHaveLength(0);
    expect(a.heldNowPaise).toBe(a.rows.filter((r) => r.deposit?.status === "HELD").reduce((s, r) => s + r.deposit!.heldPaise, 0));
  });
});
