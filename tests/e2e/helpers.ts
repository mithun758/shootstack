import { expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";

export const db = new PrismaClient();
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
export const sizes = [["1440", 1440, 900], ["360", 360, 740]] as const;
/** Inside the test range (+919000*), where the fixed sign-in code works. Never below 100000, so it cannot match a seeded number. */
export const uniquePhone = () => `9000${String(100_000 + Math.floor(Math.random() * 900_000))}`;

export async function houseZero() {
  const admins = await db.user.findMany({ where: { role: "HOUSE_ADMIN" }, orderBy: { phone: "asc" } });
  return admins[0].houseId!;
}

/** Items of the first house, free of the seeded demo bookings, in a stable order. */
export async function freeItems(n: number, offset = 0) {
  const houseId = await houseZero();
  const items = await db.item.findMany({ where: { houseId, status: "AVAILABLE" }, orderBy: { serial: "asc" } });
  return items.slice(items.length - n - offset, items.length - offset); // the tail of the list is untouched by the seed
}

export async function makeCreator(kyc: "ACTIVE" | "PENDING" = "ACTIVE", label = "Creator") {
  const n = Math.random().toString(36).slice(2, 7).toUpperCase();
  const name = `E2E ${label} ${n}`;
  const u = await db.user.create({
    data: { phone: `+91${uniquePhone()}`, role: "CREATOR", creator: { create: { name, dob: new Date("1996-05-05"), socialHandle: `@e2e${n.toLowerCase()}`, kycStatus: kyc } } },
  });
  return { id: u.id, name };
}

export async function makeBooking(o: { creatorId: string; itemIds: string[]; status?: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "CANCELLED"; fromDays?: number; toDays?: number; mode?: "AGENCY" | "CREATOR"; quotePaise?: number; depositPaise?: number; payToken?: string }) {
  const houseId = await houseZero();
  const items = await db.item.findMany({ where: { id: { in: o.itemIds } } });
  const status = o.status ?? "DRAFT";
  const at = (d: number) => { const t = new Date(); t.setUTCHours(4, 30, 0, 0); return new Date(t.getTime() + d * 86_400_000); };
  const brief = await db.brief.create({ data: { creatorId: o.creatorId, shootType: "product", status: "KIT_SENT", notes: "E2E brief" } });
  return db.booking.create({
    data: {
      code: `E2E-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, creatorId: o.creatorId, houseId, briefId: brief.id, status,
      ...(status !== "DRAFT" ? { pickupAt: at(o.fromDays ?? 60), returnAt: at(o.toDays ?? 62), fundingMode: o.mode ?? ("AGENCY" as const) } : {}),
      ...(status === "APPROVED" || status === "CANCELLED" ? { quotePaise: o.quotePaise ?? 900_000 } : {}),
      ...(o.payToken ? { payToken: o.payToken } : {}),
      items: { create: items.map((i) => ({ itemId: i.id, dayRatePaise: i.dayRateInrPaise, depositPaise: o.depositPaise ?? Math.round(i.valueInrPaise * 0.25 / 100) * 100, lineStatus: status === "APPROVED" || status === "CANCELLED" ? ("APPROVED" as const) : ("REQUESTED" as const) })) },
    },
    include: { items: true },
  });
}

/** Test items and everything hanging off them. The passport is append-only, so the guard is lifted for exactly this clean-up. */
async function purgeTestItems() {
  const items = await db.item.findMany({ where: { name: { startsWith: "E2E " } }, select: { id: true } });
  if (items.length === 0) return;
  const ids = items.map((i) => i.id);
  const lines = (await db.bookingItem.findMany({ where: { itemId: { in: ids } }, select: { id: true, bookingId: true } }));
  await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "itemId" = ANY(${ids}::uuid[])`;
  await db.handover.deleteMany({ where: { bookingItemId: { in: lines.map((l) => l.id) } } });
  await db.$executeRaw`ALTER TABLE "PassportEntry" DISABLE TRIGGER passport_append_only`;
  try { await db.passportEntry.deleteMany({ where: { itemId: { in: ids } } }); } finally { await db.$executeRaw`ALTER TABLE "PassportEntry" ENABLE TRIGGER passport_append_only`; }
  await db.bookingItem.deleteMany({ where: { id: { in: lines.map((l) => l.id) } } });
  await db.item.deleteMany({ where: { id: { in: ids } } });
}

/** Removes every stored photo under a folder, however deep. */
async function removePrefix(bucket: string, prefix: string) {
  const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data } = await s.storage.from(bucket).list(prefix, { limit: 100 });
  const files: string[] = [];
  for (const e of data ?? []) { if (e.id) files.push(`${prefix}/${e.name}`); else await removePrefix(bucket, `${prefix}/${e.name}`); }
  if (files.length) await s.storage.from(bucket).remove(files);
}

export async function cleanup() {
  const creators = await db.creatorProfile.findMany({ where: { name: { startsWith: "E2E " } }, select: { userId: true } });
  const ids = creators.map((c) => c.userId);
  if (ids.length === 0) { await purgeTestItems(); return; }
  const bookings = await db.booking.findMany({ where: { creatorId: { in: ids } }, select: { id: true } });
  const bids = bookings.map((b) => b.id);
  const houseId = await houseZero();
  for (const id of bids) await removePrefix("condition-photos", `houses/${houseId}/bookings/${id}`);
  await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ANY(${bids}::uuid[])`;
  await db.damageConcern.deleteMany({ where: { bookingId: { in: bids } } });
  // Notifications about test bookings, including the ones the real house admin and ops were sent.
  await db.$executeRaw`DELETE FROM "Notification" WHERE payload->>'bookingId' = ANY(${bids}::text[])`;
  await db.notification.deleteMany({ where: { userId: { in: ids } } });
  // The warehouse's side of a test booking: jobs and their history, pick scans, and any change offered.
  const jobs = await db.job.findMany({ where: { bookingId: { in: bids } }, select: { id: true } });
  const lines = await db.bookingItem.findMany({ where: { bookingId: { in: bids } }, select: { id: true } });
  await db.substitution.deleteMany({ where: { bookingItemId: { in: lines.map((l) => l.id) } } });
  await db.pickScan.deleteMany({ where: { jobId: { in: jobs.map((j) => j.id) } } });
  await db.jobEvent.deleteMany({ where: { jobId: { in: jobs.map((j) => j.id) } } });
  await db.job.deleteMany({ where: { id: { in: jobs.map((j) => j.id) } } });
  await db.handover.deleteMany({ where: { bookingItem: { bookingId: { in: bids } } } });
  await db.deposit.deleteMany({ where: { bookingId: { in: bids } } });
  await db.payment.deleteMany({ where: { bookingId: { in: bids } } });
  await db.webhookEvent.deleteMany({ where: { id: { startsWith: "evt_e2e" } } });
  await db.bookingItem.deleteMany({ where: { bookingId: { in: bids } } });
  await db.booking.deleteMany({ where: { id: { in: bids } } });
  await db.brief.deleteMany({ where: { creatorId: { in: ids } } });
  await db.creatorProfile.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await purgeTestItems();
  // Uploaded IDs and briefs
  const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  for (const bucket of ["id-documents", "briefs"]) for (const id of ids) {
    const { data } = await s.storage.from(bucket).list(`creators/${id}`);
    if (data?.length) await s.storage.from(bucket).remove(data.map((f) => `creators/${id}/${f.name}`));
  }
}

/** The test sign-in code. It only works for numbers in the test range, in development or demo. */
export const TEST_CODE = "123456";

/** Who `signInAs` means, found in the database, so the test signs in as a real account by its real number. */
export async function phoneFor(role: "CREATOR" | "HOUSE_ADMIN" | "OPS" | "WAREHOUSE" | "INVENTORY", opts: { name?: string; nth?: number } = {}): Promise<string> {
  if (role === "CREATOR" && opts.name) {
    const p = await db.creatorProfile.findFirst({ where: { name: { contains: opts.name } }, include: { user: true } });
    if (!p) throw new Error(`no creator called ${opts.name}`);
    return p.user.phone;
  }
  const users = await db.user.findMany({ where: { role }, orderBy: { phone: "asc" } });
  const u = users[opts.nth ?? 0];
  if (!u) throw new Error(`no ${role} number ${opts.nth ?? 0}`);
  return u.phone;
}

/** Signs in the way a person does: the number, then the code. Nothing here skips the check. */
export async function signInWithPhone(page: Page, e164: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Mobile number").fill(e164.replace(/^\+91/, ""));
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("One-time code").fill(TEST_CODE);
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
}

export async function signInAs(page: Page, role: "CREATOR" | "HOUSE_ADMIN" | "OPS" | "WAREHOUSE" | "INVENTORY", opts: { name?: string; nth?: number } = {}) {
  await signInWithPhone(page, await phoneFor(role, opts));
}

export async function noOverflow(page: Page, label: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), `overflow: ${label}`).toBe(false);
}

export async function seriousAxe(page: Page) {
  await page.waitForTimeout(450);
  // let every entrance finish (a looping trace is not one): half-faded text is not what a person sees
  await page.waitForFunction(() => document.getAnimations().every((a) => a.effect?.getTiming().iterations === Infinity || a.playState !== "running"), null, { timeout: 8000 }).catch(() => {});
  const r = await new AxeBuilder({ page }).analyze();
  const bad = r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} [${(n.any[0]?.data && JSON.stringify(n.any[0].data).slice(0, 160)) ?? n.failureSummary?.slice(0, 120)}]`).join(" | ")}`);
  if (bad.length) console.log("AXE", page.url(), bad.join("\n"));
  return bad;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Drives the date range picker to a date and clicks it. */
export async function clickDate(page: Page, d: Date) {
  const heading = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  for (let i = 0; i < 14 && (await page.locator("[aria-live=polite]", { hasText: /^[A-Z][a-z]+ \d{4}$/ }).first().textContent()) !== heading; i++) await page.getByRole("button", { name: "Next month" }).click();
  await page.getByRole("button", { name: `${d.getDate()} ${MONTHS[d.getMonth()]}`, exact: true }).click();
}


/** Items just for a test, in the first house, with a code the scanner can read. */
export async function makeTestItems(n: number, category: "CAMERA" | "LENS" | "LIGHTING" = "LENS") {
  const houseId = await houseZero();
  const out = [];
  for (let i = 0; i < n; i++) {
    const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
    out.push(await db.item.create({ data: { houseId, name: `E2E Kit ${tag}`, category, serial: `E2E-${tag}`, valueInrPaise: 10_000_000, dayRateInrPaise: 400_000, depositRuleType: "FIXED", depositRuleAmount: 1_250_000, components: ["Body", "Battery"], photos: [], qrCode: `E2EQR-${tag}` } }));
  }
  return out;
}

/**
 * A funded booking with its deposit held. Optionally already out, with a pickup handover on record.
 * By default it is ready at the counter (packed, with a pickup slot and code); `ready: false` leaves it to the warehouse to pick.
 */
export async function makeFunded(o: { creatorId: string; itemIds: string[]; status?: "FUNDED" | "PICKED_UP"; returnInHours?: number; ready?: boolean }) {
  const houseId = await houseZero();
  const items = await db.item.findMany({ where: { id: { in: o.itemIds } } });
  const now = new Date();
  const pickupAt = now; // the pickup rule is "today in India", and right now is always today
  const returnAt = o.returnInHours !== undefined ? new Date(Date.now() + o.returnInHours * 3_600_000) : new Date(now.getTime() + 2 * 86_400_000);
  const status = o.status ?? "FUNDED";
  const brief = await db.brief.create({ data: { creatorId: o.creatorId, shootType: "product", status: "KIT_SENT" } }); // the creator reaches a shoot through its brief
  const b = await db.booking.create({
    data: {
      code: `E2E-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, creatorId: o.creatorId, houseId, briefId: brief.id, status, fundingMode: "AGENCY", quotePaise: 1_000_000, pickupAt, returnAt, ...(o.ready === false ? {} : { packedAt: now, pickupSlot: now, pickupCode: `T${Math.random().toString(36).slice(2, 7).toUpperCase()}` }),
      items: { create: items.map((i) => ({ itemId: i.id, dayRatePaise: i.dayRateInrPaise, depositPaise: 1_250_000, lineStatus: "APPROVED" as const })) },
    },
    include: { items: true },
  });
  // A funded order holds its items, as a real one does.
  for (const i of items) await db.$executeRaw`INSERT INTO "ItemReservation" ("id","itemId","bookingId",period) VALUES (gen_random_uuid(), ${i.id}::uuid, ${b.id}::uuid, tstzrange(${new Date(Math.min(pickupAt.getTime(), returnAt.getTime() - 3_600_000))}::timestamptz, ${new Date(returnAt.getTime() + 4 * 3_600_000)}::timestamptz, '[)'))`;
  const dep = items.length * 1_250_000;
  await db.payment.createMany({ data: [
    { bookingId: b.id, kind: "RENTAL", payer: "AGENCY", provider: "simulated", providerRef: `${b.code}-r`, groupRef: `${b.code}-r`, amountPaise: 1_000_000, status: "PAID", paidAt: new Date() },
    { bookingId: b.id, kind: "DEPOSIT", payer: "CREATOR", provider: "simulated", providerRef: `${b.code}-d`, groupRef: `${b.code}-d`, providerPaymentId: `pay_${b.code}`, amountPaise: dep, status: "PAID", paidAt: new Date() },
  ] });
  await db.deposit.create({ data: { bookingId: b.id, heldPaise: dep, status: "HELD" } });
  if (status === "PICKED_UP") {
    const staff = await db.user.findFirstOrThrow({ where: { role: "WAREHOUSE", houseId } });
    for (const l of b.items) await db.handover.create({ data: { bookingItemId: l.id, type: "PICKUP", scannedBy: staff.id, checklist: { Body: "present", Battery: "present" }, photoPaths: [], condition: "OK" } });
  }
  return { ...b, items };
}

export const pngFile = (name = "photo.png") => ({ name, mimeType: "image/png", buffer: PNG });
