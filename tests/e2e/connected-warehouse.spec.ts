import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { cleanup, db, makeCreator, makeFunded, makeTestItems, signInAs } from "./helpers";

/**
 * Four people at once: the customer and the house admin on a laptop, the warehouse on a phone, and inventory staff.
 * Every change one makes has to show on another's screen within E2E_LIVE_MS with no reload. Run with
 * NEXT_PUBLIC_LIVE_POLL_MS=1000 on a production build (`pnpm test:connected`); the video is kept in screenshots/stage-4d/video.
 */
const LIVE_MS = Number(process.env.E2E_LIVE_MS ?? 3000);
const VIDEO = process.env.E2E_VIDEO === "0" ? undefined : { dir: "screenshots/stage-4d/video", size: { width: 1280, height: 720 } };
const SHOTS = "screenshots/stage-4d";
test.skip(process.env.E2E_CONNECTED !== "1", "timing test: run it against a production build with `pnpm test:connected`; a dev server compiles routes on first use and cannot meet a 3 s bar");
test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); await cleanup(); });
test.afterAll(async () => { await cleanup(); await db.$disconnect(); });

async function within(label: string, what: () => Promise<unknown>, started = Date.now()) {
  await what();
  const took = Date.now() - started;
  console.log(`LIVE ${label}: ${took} ms`);
  expect(took, `${label} took ${took} ms, over ${LIVE_MS} ms`).toBeLessThan(LIVE_MS);
}
const scanCode = async (phone: Page, code: string) => { await phone.getByLabel("OR TYPE THE CODE UNDER THE QR", { exact: false }).fill(code); await phone.getByRole("button", { name: "Check code" }).click(); };

test("customer, admin, warehouse and inventory watch each other's changes happen", async ({ browser }) => {
  test.setTimeout(420_000);
  const creator = await makeCreator("ACTIVE", "Story");
  const items = await makeTestItems(3);
  await db.item.updateMany({ where: { id: { in: items.map((i) => i.id) } }, data: { bin: "S1-01" } });
  const b = await makeFunded({ creatorId: creator.id, itemIds: items.map((i) => i.id), ready: false });
  const briefId = b.briefId!;

  const customer = await (await browser.newContext({ recordVideo: VIDEO, viewport: { width: 1280, height: 720 } })).newPage();
  const phone = await (await browser.newContext({ recordVideo: VIDEO, viewport: { width: 390, height: 844 } })).newPage();
  const admin = await (await browser.newContext({ recordVideo: VIDEO, viewport: { width: 1280, height: 720 } })).newPage();
  const inventory = await (await browser.newContext({ recordVideo: VIDEO, viewport: { width: 1280, height: 720 } })).newPage();
  await signInAs(customer, "CREATOR", { name: creator.name });
  await signInAs(phone, "WAREHOUSE");
  await signInAs(admin, "HOUSE_ADMIN");
  await signInAs(inventory, "INVENTORY");

  // The customer watches their order; the warehouse picks it.
  await customer.goto(`/shoots/${briefId}`);
  await expect(customer.getByText("Everything is paid, and your dates are locked.")).toBeVisible();
  await phone.goto("/w");
  const row = phone.locator("[data-job]", { hasText: b.code }).first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await row.getByRole("link").first().click();
  await phone.getByRole("link", { name: "Start scanning" }).click();

  // Warm the scan path first: a dev server compiles each route the first time it is used, which is not what is being timed.
  await scanCode(phone, "WARM-UP"); await expect(phone.locator('[data-sheet="error"]')).toBeVisible(); await phone.getByRole("button", { name: "Scan again" }).click();
  await scanCode(phone, items[0].qrCode); await expect(phone.locator('[data-sheet="ok"]')).toBeVisible(); // saved: time what happens next
  await within("first pick scan → the customer's packing counter", async () => {
    await expect(customer.locator("[data-substep]")).toContainText("PACKING · 1 / 3", { timeout: LIVE_MS });
  });
  await expect(customer.locator("[data-packing] [data-packed]")).toHaveCount(1);
  await phone.getByRole("button", { name: "Scan next" }).click();
  await scanCode(phone, items[1].qrCode); await expect(phone.locator('[data-sheet="ok"]')).toBeVisible();
  await within("second pick scan → the counter rolls", async () => {
    await expect(customer.locator("[data-substep]")).toContainText("PACKING · 2 / 3", { timeout: LIVE_MS });
  });
  await expect(customer.locator("[data-packing] [data-packed]")).toHaveCount(2);
  await customer.screenshot({ path: `${SHOTS}/customer-packing-1280.png` });
  await phone.getByRole("button", { name: "Scan next" }).click();
  await scanCode(phone, items[2].qrCode); await phone.waitForURL(/\/done$/, { timeout: 20_000 });
  await within("last pick scan → the order is READY with a slot picker", async () => {
    await expect(customer.locator("[data-ready]")).toContainText("Your kit is packed and ready.", { timeout: LIVE_MS });
    await expect(customer.locator("[data-slot-picker] [data-slot]").first()).toBeVisible({ timeout: LIVE_MS });
  });
  await customer.screenshot({ path: `${SHOTS}/customer-ready-1280.png` });

  // The handover is held until the customer chooses.
  await phone.goto("/w");
  await expect(phone.locator("[data-job][data-type=HANDOVER]", { hasText: b.code })).toContainText("WAITING FOR CUSTOMER · PICKUP SLOT");
  await customer.locator("[data-slot-picker] [data-slot]").first().click();
  await expect(customer.locator("[data-pickup-code] [data-code]")).toHaveText(/^[A-HJ-NP-Z2-9]{6}$/, { timeout: 15_000 }); // saved
  const chosen = Date.now();
  await within("slot chosen → the handover opens on the warehouse's phone", async () => { await expect(phone.locator("[data-job][data-type=HANDOVER]", { hasText: b.code })).not.toContainText("WAITING FOR CUSTOMER", { timeout: LIVE_MS }); }, chosen);
  await customer.screenshot({ path: `${SHOTS}/customer-code-1280.png` });
  const slotNote = await db.notification.findFirst({ where: { type: "PICKUP_SLOT_CHOSEN", payload: { path: ["bookingId"], equals: b.id } } });
  expect(slotNote, "the house is told the customer chose a slot").not.toBeNull();

  // A change of item: warehouse proposes, admin approves, the customer answers.
  const c2 = await makeCreator("ACTIVE", "Swapper");
  const [mine] = await makeTestItems(1); const [offer] = await makeTestItems(1);
  await db.item.updateMany({ where: { id: offer.id }, data: { dayRateInrPaise: 100_000 } });
  const b2 = await makeFunded({ creatorId: c2.id, itemIds: [mine.id], ready: false });
  const customer2 = await (await browser.newContext({ recordVideo: VIDEO, viewport: { width: 1280, height: 720 } })).newPage();
  await signInAs(customer2, "CREATOR", { name: c2.name });
  await customer2.goto(`/shoots/${b2.briefId}`);
  await phone.goto("/w");
  await phone.locator("[data-job]", { hasText: b2.code }).first().getByRole("link").first().click();
  await phone.getByRole("link", { name: "Start scanning" }).click();
  await scanCode(phone, offer.qrCode);
  await phone.getByText("SUBSTITUTE ITEM").first().click();
  await phone.getByRole("button", { name: "Send for approval" }).click();
  await admin.goto("/warehouse-desk");
  const prop = admin.locator("[data-proposal]", { hasText: b2.code });
  await expect(prop).toBeVisible({ timeout: 10_000 });
  await prop.getByRole("button", { name: "Approve" }).click();
  await expect(admin.locator("[data-proposal]", { hasText: b2.code })).toContainText("WAITING FOR THE CUSTOMER", { timeout: 15_000 }); // the approval is saved; time from here
  await within("admin approves → the customer is offered the change", async () => {
    await expect(customer2.locator("[data-substitution-card]")).toContainText("ONE ITEM CHANGED", { timeout: LIVE_MS });
  });
  await expect(customer2.locator("[data-diff]")).toContainText("PRICE");
  await customer2.screenshot({ path: `${SHOTS}/customer-substitution-1280.png` });
  await customer2.getByRole("button", { name: "Accept" }).click();
  await expect(customer2.locator("[data-substitution-card]")).toHaveCount(0, { timeout: 10_000 });
  await within("customer accepts → the warehouse can pick the new item", async () => {
    await phone.goto(phone.url());
    await scanCode(phone, offer.qrCode);
    await expect(phone.locator('[data-sheet="ok"], [data-pick-progress]').first()).toBeVisible({ timeout: LIVE_MS + 4000 });
  });

  // Inventory approves a picture; the customer's rack shows its credit.
  const key = `e2e-story-${Math.random().toString(36).slice(2, 6)}`;
  fs.mkdirSync(`public/gear-public/${key}`, { recursive: true });
  const sharp = (await import("sharp")).default;
  const img = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 80, g: 90, b: 100 } } }).webp().toBuffer();
  fs.writeFileSync(`public/gear-public/${key}/p-640.webp`, img); fs.writeFileSync(`public/gear-public/${key}/p-1600.webp`, img);
  const pend = await db.gearImage.create({ data: { modelKey: "sony-fx3", storagePath: `${key}/p`, width: 1600, height: 1200, source: "WIKIMEDIA", author: "E2E Story", licence: "CC BY 4.0", sourceUrl: "https://commons.wikimedia.org/wiki/File:E2E.jpg", status: "PENDING_REVIEW" } });
  try {
    await customer.goto("/gear/item/sony-fx3");
    await expect(customer.getByText("E2E STORY")).toHaveCount(0); // pending is invisible to customers
    await inventory.goto("/inventory/images/review");
    await inventory.locator(`[data-pending="${pend.id}"]`).click();
    await inventory.keyboard.press("c");
    await expect.poll(async () => (await db.gearImage.findUnique({ where: { id: pend.id } }))?.status).toBe("APPROVED");
    await customer.reload();
    await expect(customer.getByText(/PHOTO · E2E STORY · CC BY 4\.0 · WIKIMEDIA/)).toBeVisible();
  } finally { await db.gearImage.delete({ where: { id: pend.id } }).catch(() => {}); fs.rmSync(`public/gear-public/${key}`, { recursive: true, force: true }); }

  for (const p of [customer, customer2, phone, admin, inventory]) await p.context().close();
});
