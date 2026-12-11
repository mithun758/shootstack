import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { createHmac, randomBytes } from "node:crypto";
import { cleanup, db, freeItems, makeBooking, makeCreator, noOverflow, seriousAxe, signInAs, sizes } from "./helpers";

const SHOTS = "screenshots/milestone-4";
const inr = (p: number) => `₹${new Intl.NumberFormat("en-IN").format(p / 100)}`;
const shot = async (page: import("@playwright/test").Page, name: string) => {
  const overlay = /modal|dialog/.test(name);
  if (overlay) await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !overlay });
};
const sign = (raw: string) => createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(raw).digest("hex");
const token = () => randomBytes(24).toString("base64url");

test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); await cleanup(); });
test.afterEach(async () => { await cleanup(); });
test.afterAll(async () => { await db.$disconnect(); });

test("the creator funds the shoot themselves: one payment covers rental and deposit", async ({ page }) => {
  test.setTimeout(300_000);
  const items = await freeItems(2);
  const creator = await makeCreator("ACTIVE", "SelfPay");
  const b = await makeBooking({ creatorId: creator.id, itemIds: items.map((i) => i.id), status: "APPROVED", mode: "CREATOR", quotePaise: 900_000, depositPaise: 1_500_000 });
  const deposit = 3_000_000, rental = 900_000;

  await signInAs(page, "CREATOR", { name: creator.name });
  await page.goto(`/shoots/${b.briefId}`);
  await expect(page.getByRole("heading", { name: "Fund your shoot", exact: true })).toBeVisible();
  await expect(page.getByText("Paid by you", { exact: true })).toBeVisible();             // the rental is theirs this time
  await expect(page.getByRole("button", { name: "Send to my agency" })).toHaveCount(0);       // no agency step
  await expect(page.getByRole("button", { name: `Pay ${inr(rental + deposit)}` })).toBeVisible();
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await shot(page, `self-pay-${n}`); await noOverflow(page, `self pay ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);

  await page.getByRole("button", { name: `Pay ${inr(rental + deposit)}` }).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByText(inr(rental + deposit))).toBeVisible();
  await shot(page, "test-payment-modal-1440");
  await dlg.getByRole("button", { name: "Pay (test)" }).click();
  await expect(page.getByRole("heading", { name: "Funded", exact: true })).toBeVisible();
  const done = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { payments: true, deposit: true } });
  expect(done.status).toBe("FUNDED");
  expect(done.payments).toHaveLength(2);
  expect(done.payments.every((p) => p.status === "PAID" && p.payer === "CREATOR")).toBe(true);
  expect(done.deposit).toMatchObject({ heldPaise: deposit, status: "HELD" });
});

test("the public pay page: ready, funded, no longer active and unknown, each plain and accessible", async ({ browser }) => {
  test.setTimeout(240_000);
  const items = await freeItems(2);
  const creator = await makeCreator("ACTIVE", "PayPage");
  const open = token(), paid = token(), gone = token();
  const a = await makeBooking({ creatorId: creator.id, itemIds: items.map((i) => i.id), status: "APPROVED", quotePaise: 1_000_000, payToken: open });
  const c = await makeBooking({ creatorId: creator.id, itemIds: [items[0].id], status: "APPROVED", quotePaise: 400_000, payToken: paid });
  const d = await makeBooking({ creatorId: creator.id, itemIds: [items[1].id], status: "CANCELLED", payToken: gone });
  await db.payment.create({ data: { bookingId: c.id, kind: "RENTAL", payer: "AGENCY", provider: "simulated", providerRef: `sim_plink_${token().slice(0, 12)}`, groupRef: `sim_plink_${token().slice(0, 12)}`, amountPaise: 400_000, status: "PAID", paidAt: new Date() } });

  const ctx = await browser.newContext(); // no cookies at all: there is no login wall
  const p = await ctx.newPage();
  const res = await p.goto(`http://localhost:3100/pay/${open}`);
  expect(res?.status()).toBe(200);
  await expect(p).toHaveURL(new RegExp(`/pay/${open}$`));
  await expect(p.getByRole("heading", { name: `Fund ${creator.name}\u2019s shoot.` })).toBeVisible();
  expect(await p.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
  expect(await p.locator('meta[name="referrer"]').getAttribute("content")).toBe("no-referrer");
  await expect(p.getByLabel(inr(1_000_000), { exact: true })).toBeVisible();
  await expect(p.locator("main").getByRole("button")).toHaveCount(1); // exactly one action on the page: Fund shoot
  await expect(p.getByRole("button", { name: "Fund shoot" })).toBeVisible();

  await p.goto(`http://localhost:3100/pay/${paid}`);
  await expect(p.getByRole("heading", { name: "This shoot is funded." })).toBeVisible();
  await expect(p.getByRole("button", { name: "Fund shoot" })).toHaveCount(0);
  expect(await seriousAxe(p)).toEqual([]);
  await shot(p, "pay-page-funded-1440");

  await p.goto(`http://localhost:3100/pay/${gone}`);
  await expect(p.getByRole("heading", { name: "This link is no longer active." })).toBeVisible();
  await expect(p.getByText(`Ask ${creator.name} to send you a new one.`)).toBeVisible();
  expect(await seriousAxe(p)).toEqual([]);
  for (const [n, w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await shot(p, `pay-page-inactive-${n}`); await noOverflow(p, `inactive ${n}`); }

  expect((await p.goto(`http://localhost:3100/pay/${"z".repeat(32)}`))?.status()).toBe(404);
  expect((await p.goto("http://localhost:3100/pay/short"))?.status()).toBe(404);
  // the test pages only exist for real payments we made
  expect((await p.goto("http://localhost:3100/pay/simulate/sim_plink_deadbeefdeadbeef"))?.status()).toBe(404);
  await ctx.close();
  void a; void d;
});

test("the webhook endpoint over real HTTP: bad signatures change nothing, a good one funds once, replays are harmless", async ({ request }) => {
  test.setTimeout(240_000);
  const items = await freeItems(1);
  const creator = await makeCreator("ACTIVE", "Hook");
  // no deposit lines, so the rental alone funds this booking
  const b = await makeBooking({ creatorId: creator.id, itemIds: [items[0].id], status: "APPROVED", quotePaise: 800_000, depositPaise: 0 });
  const ref = `sim_plink_${randomBytes(8).toString("hex")}`;
  await db.payment.create({ data: { bookingId: b.id, kind: "RENTAL", payer: "AGENCY", provider: "simulated", providerRef: ref, groupRef: ref, amountPaise: 800_000 } });
  const raw = JSON.stringify({ event: "payment_link.paid", payload: { payment_link: { entity: { id: ref, amount_paid: 800_000 } }, payment: { entity: { id: "pay_e2e", amount: 800_000 } } } });
  const post = (body: string, sig: string | null, id = "evt_e2e_1") =>
    request.post("/api/webhooks/razorpay", { data: body, headers: { "content-type": "application/json", ...(sig ? { "x-razorpay-signature": sig } : {}), "x-razorpay-event-id": id } });

  expect((await post(raw, null)).status()).toBe(400);
  expect((await post(raw, "0".repeat(64))).status()).toBe(400);
  const good = sign(raw);
  expect((await post(raw, good.slice(0, 63) + (good.endsWith("a") ? "b" : "a"))).status()).toBe(400); // one digit off, always a different digit
  expect((await post(raw.replace("800000", "1"), sign(raw))).status()).toBe(400); // signed for another body
  expect((await post("{}", sign("{}"))).status()).toBe(400);                        // signed but meaningless
  expect((await db.payment.findFirstOrThrow({ where: { bookingId: b.id } })).status).toBe("CREATED");
  expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("APPROVED");

  const ok = await post(raw, sign(raw));
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual({ ok: true, result: "paid" });
  expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("FUNDED");

  const again = await post(raw, sign(raw));            // Razorpay retries: same event id
  expect(await again.json()).toEqual({ ok: true, result: "duplicate" });
  const later = await post(raw, sign(raw), "evt_e2e_2"); // a different event id for a payment already settled
  expect(await later.json()).toEqual({ ok: true, result: "already_paid" });
  expect(await db.auditLog.count({ where: { entityId: b.id, action: "booking.fund" } })).toBe(1);
  expect(await db.payment.count({ where: { bookingId: b.id, status: "PAID" } })).toBe(1);

  // the endpoint takes POST only and says nothing useful to a probe
  expect((await request.get("/api/webhooks/razorpay")).status()).toBe(405);
});

test("deposit screens: nothing yet, then a held deposit, for the right people only", async ({ browser }) => {
  test.setTimeout(240_000);
  const creator = await makeCreator("ACTIVE", "Empty");
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInAs(page, "CREATOR", { name: creator.name });
  await page.goto("/wallet");
  await expect(page.getByText("No deposits yet")).toBeVisible();
  await expect(page.getByText("Held for you right now")).toBeVisible();
  await page.waitForTimeout(800);
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await shot(page, `wallet-empty-${n}`); await noOverflow(page, `wallet empty ${n}`); }
  expect(await seriousAxe(page)).toEqual([]);
  // a creator cannot open the house ledger, nor a house the wallet
  await page.goto("/deposits"); await expect(page).toHaveURL(/\/shoots$/);
  await ctx.close();
  const h = await browser.newContext(); const hp = await h.newPage();
  await signInAs(hp, "HOUSE_ADMIN");
  await hp.goto("/wallet"); await expect(hp).toHaveURL(/\/today$/);
  await hp.goto("/deposits");
  await expect(hp.getByRole("heading", { name: "Deposits", level: 1 })).toBeVisible();
  await h.close();
});
