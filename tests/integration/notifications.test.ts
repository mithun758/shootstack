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

run("notifications against real Postgres", () => {
  const db = new PrismaClient({ datasourceUrl: url });
  const tag = `nt${Date.now().toString(36)}`;
  const phone = () => `+919${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  type U = Awaited<ReturnType<typeof mkUser>>;
  let houseA = "", itemA = "", itemB = "";
  let ana: U, quiet: U, admin: U, ops: U, ben: U;

  async function mkUser(role: "CREATOR" | "HOUSE_ADMIN" | "OPS", o: { houseId?: string; optIn?: boolean; kyc?: "ACTIVE" | "PENDING"; name?: string } = {}) {
    return db.user.create({ data: { phone: phone(), role, houseId: o.houseId ?? null, whatsappOptIn: o.optIn ?? false, ...(role === "CREATOR" ? { creator: { create: { name: `${tag} ${o.name ?? "x"}`, dob: new Date("1995-01-01"), socialHandle: "@n", kycStatus: o.kyc ?? "ACTIVE" } } } : {}) }, include: { creator: true } });
  }
  const as = (u: U) => db.user.findUniqueOrThrow({ where: { id: u.id }, include: { creator: true } });

  beforeAll(async () => {
    houseA = (await db.rentalHouse.create({ data: { name: `${tag} House`, address: "t", pickupLocation: "Door 7" } })).id;
    const mk = (serial: string) => db.item.create({ data: { houseId: houseA, name: `${tag} ${serial}`, category: "LENS", serial, valueInrPaise: 10_000_000, dayRateInrPaise: 250_000, depositRuleType: "FIXED", depositRuleAmount: 100, components: ["x"], photos: [], qrCode: `${tag}-${serial}` } });
    itemA = (await mk("A")).id; itemB = (await mk("B")).id;
    ana = await mkUser("CREATOR", { optIn: true, name: "Ana" }); quiet = await mkUser("CREATOR", { optIn: false, name: "Quiet" }); ben = await mkUser("CREATOR", { optIn: true, name: "Ben", kyc: "PENDING" });
    admin = await mkUser("HOUSE_ADMIN", { houseId: houseA, optIn: true }); ops = await mkUser("OPS", { optIn: true });
  });

  afterAll(async () => {
    const bs = (await db.booking.findMany({ where: { houseId: houseA }, select: { id: true } })).map((b) => b.id);
    await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ANY(${bs}::uuid[])`;
    await db.bookingItem.deleteMany({ where: { bookingId: { in: bs } } });
    await db.booking.deleteMany({ where: { id: { in: bs } } });
    const users = [ana, quiet, ben, admin, ops].map((u) => u.id);
    await db.notification.deleteMany({ where: { userId: { in: users } } });
    await db.brief.deleteMany({ where: { creatorId: { in: users } } });
    await db.creatorProfile.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.item.deleteMany({ where: { houseId: houseA } });
    await db.rentalHouse.deleteMany({ where: { id: houseA } });
    await db.$disconnect();
  });

  const channel = async () => {
    const sent: { to: string; title: string; body: string; link: string }[] = [];
    const { setWhatsAppChannel } = await import("@/lib/services/whatsapp");
    setWhatsAppChannel({ name: "test", send: async (m) => { sent.push(m); } });
    return sent;
  };

  async function pending(creator: U, o: { status?: "PENDING_APPROVAL" | "FUNDED" | "APPROVED"; pickupAt?: Date; items?: string[] } = {}) {
    const brief = await db.brief.create({ data: { creatorId: creator.id, shootType: "product", status: "KIT_SENT" } });
    const pickupAt = o.pickupAt ?? new Date("2031-08-10T04:30:00Z");
    return db.booking.create({ data: { code: `N-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, creatorId: creator.id, houseId: houseA, briefId: brief.id, status: o.status ?? "PENDING_APPROVAL", fundingMode: "AGENCY", quotePaise: 500_000, pickupAt, returnAt: new Date(pickupAt.getTime() + 2 * 86_400_000), items: { create: (o.items ?? [itemA]).map((i) => ({ itemId: i, dayRatePaise: 250_000, depositPaise: 100_000, lineStatus: o.status === "PENDING_APPROVAL" || !o.status ? ("REQUESTED" as const) : ("APPROVED" as const) })) } }, include: { items: true } });
  }
  const inApp = (userId: string, type: string, bookingId?: string) => db.notification.findMany({ where: { userId, type, channel: "IN_APP", ...(bookingId ? { payload: { path: ["bookingId"], equals: bookingId } } : {}) } });

  it("one notification is an in-app row and a WhatsApp outbox row, written together", async () => {
    const { notifyAll } = await import("@/lib/services/notifications");
    await notifyAll(db, [{ userId: ana.id, type: "KIT_READY", payload: { houseName: "H", href: "/shoots" } }]);
    const rows = await db.notification.findMany({ where: { userId: ana.id, type: "KIT_READY" } });
    expect(rows.map((r) => r.channel).sort()).toEqual(["IN_APP", "WHATSAPP"]);
    expect(rows.find((r) => r.channel === "WHATSAPP")).toMatchObject({ sentAt: null, attempts: 0 });
    await notifyAll(db, []); // nothing to say is not an error
  });

  it("the outbox messages only people who agreed, skips the rest, and retries a failure", async () => {
    const { notifyAll, flushOutbox } = await import("@/lib/services/notifications");
    const sent = await channel();
    await notifyAll(db, [{ userId: ana.id, type: "KIT_READY", payload: { houseName: "Frame", href: "/shoots/x" } }, { userId: quiet.id, type: "KIT_READY", payload: { houseName: "Frame", href: "/shoots/x" } }]);
    const r = await flushOutbox({ userIds: [ana.id, quiet.id] });
    expect(r.sent).toBeGreaterThanOrEqual(1);
    expect(r.skipped).toBeGreaterThanOrEqual(1);
    expect(sent.every((m) => m.to === ana.phone)).toBe(true);           // only the person who opted in
    expect(sent.some((m) => m.to === quiet.phone)).toBe(false);
    expect(sent.at(-1)).toMatchObject({ title: "Your kit is ready", body: expect.stringContaining("Frame") });
    expect(sent.at(-1)!.link).toContain("/shoots/x");
    expect(await db.notification.count({ where: { userId: quiet.id, channel: "WHATSAPP", lastError: "skipped: no consent", sentAt: { not: null } } })).toBeGreaterThanOrEqual(1);
    expect(await db.notification.count({ where: { userId: { in: [ana.id, quiet.id] }, channel: "WHATSAPP", sentAt: null } })).toBe(0);

    // a provider outage: recorded, not lost, and tried again
    const { setWhatsAppChannel } = await import("@/lib/services/whatsapp");
    let up = false; const got: string[] = [];
    setWhatsAppChannel({ name: "flaky", send: async (m) => { if (!up) throw new Error("WhatsApp is down"); got.push(m.title); } });
    await notifyAll(db, [{ userId: ana.id, type: "REQUEST_SENT", payload: { houseName: "Frame", href: "/shoots/x" } }]);
    expect(await flushOutbox({ userIds: [ana.id] })).toMatchObject({ failed: 1, sent: 0 });
    const row = await db.notification.findFirstOrThrow({ where: { userId: ana.id, type: "REQUEST_SENT", channel: "WHATSAPP" } });
    expect(row).toMatchObject({ sentAt: null, attempts: 1, lastError: "WhatsApp is down" });
    up = true;
    expect(await flushOutbox({ userIds: [ana.id] })).toMatchObject({ sent: 1, failed: 0 });
    expect(got).toEqual(["Request sent"]);
    expect((await db.notification.findUniqueOrThrow({ where: { id: row.id } }))).toMatchObject({ attempts: 2, lastError: null, sentAt: expect.any(Date) });
  });

  it("gives up on a message after five failed attempts, and two flushes never send the same one twice", async () => {
    const { notifyAll, flushOutbox } = await import("@/lib/services/notifications");
    const { setWhatsAppChannel } = await import("@/lib/services/whatsapp");
    let calls = 0;
    setWhatsAppChannel({ name: "down", send: async () => { calls++; throw new Error("nope"); } });
    await notifyAll(db, [{ userId: ben.id, type: "KYC_ACTIVE", payload: { href: "/shoots" } }]);
    for (let i = 0; i < 7; i++) await flushOutbox({ userIds: [ben.id] });
    expect(calls).toBe(5);
    expect(await db.notification.findFirstOrThrow({ where: { userId: ben.id, channel: "WHATSAPP" } })).toMatchObject({ attempts: 5, sentAt: null });

    const sent: string[] = [];
    setWhatsAppChannel({ name: "ok", send: async (m) => { await new Promise((r) => setTimeout(r, 40)); sent.push(m.title); } });
    await notifyAll(db, [{ userId: ana.id, type: "KYC_REJECTED", payload: { href: "/shoots" } }]);
    await Promise.all([flushOutbox({ userIds: [ana.id] }), flushOutbox({ userIds: [ana.id] }), flushOutbox({ userIds: [ana.id] })]);
    expect(sent.filter((t) => t === "We could not verify your account")).toHaveLength(1);
  });

  it("the development channel logs a masked number, never the real one", async () => {
    const { setWhatsAppChannel, ConsoleWhatsApp } = await import("@/lib/services/whatsapp");
    setWhatsAppChannel(null);
    const spy = vi.spyOn(console, "info").mockImplementation(() => {});
    await new ConsoleWhatsApp().send({ to: "+919876543210", title: "Pickup tomorrow", body: "SS-1 is ready", link: "http://x/y" });
    const line = String(spy.mock.calls.at(-1)?.[0]);
    expect(line).toContain("+9198••••210");
    expect(line).not.toContain("9876543210");
    spy.mockRestore();
  });

  it("every status change tells the right people, inside the same transaction", async () => {
    const { approveBooking, rejectBooking } = await import("@/lib/db/bookings");
    await channel();
    const a = await pending(ana), r = await pending(ana, { items: [itemB] });
    const adm = await as(admin);

    expect(await approveBooking(adm, a.id, { kind: "partial", approvedLineIds: [a.items[0].id], quotePaise: 450_000 })).toMatchObject({ ok: true });
    const approved = await inApp(ana.id, "BOOKING_APPROVED", a.id);
    expect(approved).toHaveLength(1);
    expect(approved[0].payload).toMatchObject({ partial: true, quotePaise: 450_000, houseName: `${tag} House`, href: expect.stringMatching(/^\/shoots\//) });
    expect(await db.notification.count({ where: { userId: ana.id, type: "BOOKING_APPROVED", channel: "WHATSAPP", payload: { path: ["bookingId"], equals: a.id } } })).toBe(1);

    expect(await rejectBooking(adm, r.id, "Booked for another shoot")).toEqual({ ok: true });
    expect((await inApp(ana.id, "BOOKING_REJECTED", r.id))[0].payload).toMatchObject({ reason: "Booked for another shoot" });
    expect(await inApp(admin.id, "BOOKING_REJECTED", r.id)).toHaveLength(0); // the house is not told about its own decision
  });

  it("a change that fails or rolls back sends nothing", async () => {
    const { approveBooking } = await import("@/lib/db/bookings");
    const first = await pending(ana, { items: [itemA], pickupAt: new Date("2031-09-01T04:30:00Z") });
    const second = await pending(quiet, { items: [itemA], pickupAt: new Date("2031-09-02T04:30:00Z") });
    const adm = await as(admin);
    expect(await approveBooking(adm, first.id, { kind: "all" })).toMatchObject({ ok: true });
    expect(await approveBooking(adm, second.id, { kind: "all" })).toEqual({ ok: false, message: "This item was just booked for overlapping dates" });
    expect(await db.notification.count({ where: { userId: quiet.id, payload: { path: ["bookingId"], equals: second.id } } })).toBe(0);
  });

  it("a new request is announced to the house, and confirmed to the creator, by submitting", async () => {
    const { requestBooking } = await import("@/lib/db/bookings");
    const brief = await db.brief.create({ data: { creatorId: ana.id, shootType: "product", status: "KIT_SENT" } });
    const draft = await db.booking.create({ data: { code: `N-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, creatorId: ana.id, houseId: houseA, briefId: brief.id, status: "DRAFT", items: { create: [{ itemId: itemB, dayRatePaise: 250_000, depositPaise: 100_000 }] } } });
    const r = await requestBooking(await as(ana), { bookingId: draft.id, pickupKey: "2031-10-10", returnKey: "2031-10-12", fundingMode: "AGENCY" });
    expect(r).toMatchObject({ ok: true });
    expect((await inApp(admin.id, "NEW_REQUEST", draft.id))[0].payload).toMatchObject({ renter: `${tag} Ana`, items: 1, href: "/inbox" });
    expect(await inApp(ana.id, "REQUEST_SENT", draft.id)).toHaveLength(1);
  });

  it("KYC decisions and kits tell the creator", async () => {
    const { decideKyc } = await import("@/lib/db/creators");
    const { sendKit } = await import("@/lib/db/bookings");
    const before = (await inApp(ben.id, "KYC_ACTIVE")).length; // an earlier test also messaged this user
    expect(await decideKyc(await as(ops), ben.id, "ACTIVE")).toEqual({ ok: true });
    expect(await inApp(ben.id, "KYC_ACTIVE")).toHaveLength(before + 1);
    const brief = await db.brief.create({ data: { creatorId: ben.id, shootType: "product" } });
    const k = await sendKit(await as(ops), { briefId: brief.id, houseId: houseA, itemIds: [itemA] });
    expect(k.ok).toBe(true);
    expect((await inApp(ben.id, "KIT_READY"))[0].payload).toMatchObject({ houseName: `${tag} House`, href: `/shoots/${brief.id}` });
  });

  it("the day-before reminder goes out once, from 9 am IST, to the creator and the house", async () => {
    const { runPickupReminders } = await import("@/lib/db/reminders");
    const sent = await channel();
    const pickup = new Date("2031-11-20T04:30:00Z"); // 10:00 am IST on the 20th
    const b = await pending(ana, { status: "FUNDED", pickupAt: pickup });
    const scope = { bookingIds: [b.id] };
    expect(await runPickupReminders(new Date("2031-11-19T03:29:00Z"), scope)).toMatchObject({ reminded: 0 });          // 8:59 am IST on the 19th
    expect(await runPickupReminders(new Date("2031-11-19T03:30:00Z"), scope)).toMatchObject({ checked: 1, reminded: 1 }); // 9:00 am
    expect(await runPickupReminders(new Date("2031-11-19T09:00:00Z"), scope)).toMatchObject({ reminded: 0 });          // never twice
    expect(await runPickupReminders(new Date("2031-11-20T05:00:00Z"), scope)).toMatchObject({ reminded: 0 });          // after the pickup
    const mine = await inApp(ana.id, "PICKUP_REMINDER", b.id);
    expect(mine).toHaveLength(1);
    expect(mine[0].payload).toMatchObject({ when: "tomorrow", pickupLocation: "Door 7" });
    expect(await inApp(admin.id, "PICKUP_REMINDER", b.id)).toHaveLength(1);
    expect(sent.some((m) => m.title === "Pickup tomorrow" && m.to === ana.phone)).toBe(true);
    expect(await runPickupReminders(new Date("2031-11-19T04:00:00Z"), { bookingIds: [] })).toMatchObject({ checked: 0 }); // scoping to nothing touches nothing
  });

  it("an unopted creator still sees the in-app reminder but is never messaged", async () => {
    const { runPickupReminders } = await import("@/lib/db/reminders");
    const sent = await channel();
    const b = await pending(quiet, { status: "FUNDED", pickupAt: new Date("2031-12-05T04:30:00Z") });
    await runPickupReminders(new Date("2031-12-04T04:00:00Z"), { bookingIds: [b.id] });
    expect(await inApp(quiet.id, "PICKUP_REMINDER", b.id)).toHaveLength(1);
    expect(sent.some((m) => m.to === quiet.phone)).toBe(false);
  });
});
