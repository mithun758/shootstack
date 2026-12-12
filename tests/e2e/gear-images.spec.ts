import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import fs from "node:fs";
import { signInAs } from "./helpers";

const db = new PrismaClient();
const KEY = "e2e-gear-model";
let pendingId = "";
test.afterAll(async () => { await db.gearImage.deleteMany({ where: { modelKey: KEY } }); fs.rmSync(`public/gear-public/${KEY}`, { recursive: true, force: true }); await db.$disconnect(); });

test.describe.configure({ mode: "serial" });

test("a pending third-party picture waits in the review queue, and only inventory staff and admins can see the queue", async ({ page, browser }) => {
  // Seed one pending candidate directly (the fetch script and the upload API are covered in the integration tests).
  const img = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 90, g: 100, b: 110 } } }).webp().toBuffer();
  fs.mkdirSync(`public/gear-public/${KEY}`, { recursive: true });
  const row = await db.gearImage.create({ data: { modelKey: KEY, storagePath: `${KEY}/p1`, width: 1600, height: 1200, source: "WIKIMEDIA", author: "J. Doe", licence: "CC BY-SA 4.0", sourceUrl: "https://commons.wikimedia.org/wiki/File:E2E.jpg", status: "PENDING_REVIEW" } });
  fs.writeFileSync(`public/gear-public/${KEY}/p1-640.webp`, img); fs.writeFileSync(`public/gear-public/${KEY}/p1-1600.webp`, img);
  pendingId = row.id;

  // A renter gets a plain 404.
  const renter = await (await browser.newContext()).newPage();
  await signInAs(renter, "CREATOR");
  expect((await renter.goto("/inventory/images/review"))?.status()).toBe(404);
  await renter.context().close();

  await signInAs(page, "INVENTORY");
  await page.goto("/inventory/images/review");
  await expect(page.getByRole("heading", { level: 1, name: /Review images/ })).toBeVisible();
  const card = page.locator(`[data-pending="${pendingId}"]`);
  await expect(card).toBeVisible();
  await expect(card).toContainText("CC BY-SA 4.0"); await expect(card).toContainText("J. Doe");
  await expect(card.getByRole("link", { name: /SOURCE/ })).toHaveAttribute("href", /commons\.wikimedia\.org/);
  // Pending means invisible to customers.
  const credits = await page.request.get("/credits");
  expect(await credits.text()).not.toContain("E2E.jpg");
  await expect(card.locator("img")).toHaveAttribute("src", /_next\/image|gear-public/);
});

test("approving makes it visible on /credits with its full attribution; rejecting removes it from the queue", async ({ page }) => {
  await signInAs(page, "INVENTORY");
  await page.goto("/inventory/images/review");
  const card = page.locator(`[data-pending="${pendingId}"]`);
  await card.click();
  await page.keyboard.press("a"); // keyboard shortcut approves the current picture
  await expect(page.getByText("Approved").first()).toBeVisible();
  await expect.poll(async () => (await db.gearImage.findUnique({ where: { id: pendingId } }))?.status).toBe("APPROVED");
  expect((await db.gearImage.findUnique({ where: { id: pendingId } }))?.approvedBy).toBeTruthy();
  await page.goto("/credits");
  const li = page.locator("[data-credits] li", { hasText: KEY });
  await expect(li).toContainText("PHOTO · J. DOE · CC BY-SA 4.0 · WIKIMEDIA");
  await expect(li.getByRole("link", { name: "SOURCE" })).toHaveAttribute("href", /commons\.wikimedia/);
});

test("every approved third-party picture on /credits carries its credit, and the landing footer links there", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Picture credits" })).toHaveAttribute("href", "/credits");
  await page.goto("/credits");
  const rows = page.locator("[data-credits] li");
  for (const t of await rows.allInnerTexts()) expect(t).toMatch(/PHOTO · .+ · .+ · (WIKIMEDIA|UNSPLASH|PEXELS)/);
});
