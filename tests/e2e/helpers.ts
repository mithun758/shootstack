import { expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";

export const db = new PrismaClient();
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
export const sizes = [["1440", 1440, 900], ["360", 360, 740]] as const;
export const uniquePhone = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;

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

export async function cleanup() {
  const creators = await db.creatorProfile.findMany({ where: { name: { startsWith: "E2E " } }, select: { userId: true } });
  const ids = creators.map((c) => c.userId);
  if (ids.length === 0) return;
  const bookings = await db.booking.findMany({ where: { creatorId: { in: ids } }, select: { id: true } });
  const bids = bookings.map((b) => b.id);
  await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ANY(${bids}::uuid[])`;
  await db.deposit.deleteMany({ where: { bookingId: { in: bids } } });
  await db.payment.deleteMany({ where: { bookingId: { in: bids } } });
  await db.webhookEvent.deleteMany({ where: { id: { startsWith: "evt_e2e" } } });
  await db.bookingItem.deleteMany({ where: { bookingId: { in: bids } } });
  await db.booking.deleteMany({ where: { id: { in: bids } } });
  await db.brief.deleteMany({ where: { creatorId: { in: ids } } });
  await db.creatorProfile.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  // Uploaded IDs and briefs
  const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  for (const bucket of ["id-documents", "briefs"]) for (const id of ids) {
    const { data } = await s.storage.from(bucket).list(`creators/${id}`);
    if (data?.length) await s.storage.from(bucket).remove(data.map((f) => `creators/${id}/${f.name}`));
  }
}

export async function signInAs(page: Page, role: "CREATOR" | "HOUSE_ADMIN" | "OPS" | "WAREHOUSE", opts: { name?: string; nth?: number } = {}) {
  await page.goto("/login");
  const section = page.locator(`section[aria-labelledby="r-${role}"] button`);
  await (opts.name ? section.filter({ hasText: opts.name }).first() : section.nth(opts.nth ?? 0)).click();
  await page.waitForURL((u) => u.pathname !== "/login");
}

export async function noOverflow(page: Page, label: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), `overflow: ${label}`).toBe(false);
}

export async function seriousAxe(page: Page) {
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
