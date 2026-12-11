import { signInAs } from "./helpers";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";

const SHOTS = "screenshots/milestone-2";
const db = new PrismaClient();
const RUN = Date.now().toString(36).toUpperCase();
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function signInHouse(page: Page, n = 0) {
  await signInAs(page, "HOUSE_ADMIN", { nth: n });
  await page.waitForURL((u) => u.pathname === "/inbox"); // /orders redirects to the inbox until the orders screen replaces it
}
// Overlays are fixed to the viewport, so they are captured at viewport size; pages are captured in full.
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !/drawer|qr-|detail|conflict/.test(name) });
const sizes = [["1440", 1440, 900], ["360", 360, 740]] as const;
async function noOverflow(page: Page, label: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), `overflow: ${label}`).toBe(false);
}
async function seriousAxe(page: Page) {
  const r = await new AxeBuilder({ page }).analyze();
  return r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
}


/** Each test that needs an item makes its own, so tests never depend on each other. */
async function makeItem(houseIndex = 0) {
  const houses = await db.rentalHouse.findMany({ orderBy: { name: "asc" } });
  const admin = await db.user.findMany({ where: { role: "HOUSE_ADMIN" }, orderBy: { phone: "asc" } });
  const houseId = admin[houseIndex].houseId ?? houses[0].id;
  const n = Math.random().toString(36).slice(2, 8).toUpperCase();
  return db.item.create({ data: { houseId, name: `E2E Lens ${n}`, category: "LENS", serial: `E2E-${n}`, valueInrPaise: 10000000, dayRateInrPaise: 250000, depositRuleType: "PERCENT_OF_VALUE", depositRuleAmount: 25, components: ["Lens"], photos: [], qrCode: `E2E-QR-${n}` } });
}

test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await db.item.deleteMany({ where: { name: { startsWith: "E2E " } } }); // leftovers from a failed run
});
test.afterEach(async () => {
  // Keep test items out of every screenshot that follows.
  await db.item.deleteMany({ where: { name: { startsWith: "E2E " } } });
});

test.afterAll(async () => {
  await db.item.deleteMany({ where: { name: { startsWith: "E2E " } } });
  await db.$disconnect();
});

test.describe("catalogue", () => {
  test("0 screenshots and accessibility at 1440 and 360", async ({ page }) => {
    await signInHouse(page);
    for (const [name, w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/catalogue");
      await page.getByRole("button", { name: /QR label for/ }).first().waitFor();
      await page.waitForTimeout(700);
      await shot(page, `catalogue-grid-${name}`);
      await noOverflow(page, `catalogue grid ${name}`);
      expect(await seriousAxe(page)).toEqual([]);
      await page.getByRole("button", { name: "Table view" }).click();
      await page.waitForTimeout(500);
      await shot(page, `catalogue-table-${name}`);
      await noOverflow(page, `catalogue table ${name}`);
      await page.getByRole("button", { name: "Grid view" }).click();
    }
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/catalogue");
    await page.getByRole("button", { name: "Add item" }).click();
    await page.waitForTimeout(500);
    await shot(page, "catalogue-drawer-360");
  });

  test("lists items in grid and table, searches and filters", async ({ page }) => {
    await signInHouse(page);
    await page.goto("/catalogue");
    await expect(page.getByRole("heading", { level: 1, name: "Catalogue" })).toBeVisible();
    const cards = page.locator("ul >> li").filter({ has: page.getByRole("button", { name: /QR label for/ }) });
    await expect(cards.first()).toBeVisible();
    const total = await cards.count();
    expect(total).toBeGreaterThan(5);

    await page.getByRole("button", { name: "Table view" }).click();
    await expect(page.getByRole("columnheader", { name: "Day rate" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Deposit" })).toBeVisible();
    await page.getByRole("button", { name: "Grid view" }).click();

    await page.getByPlaceholder("Search name or serial").fill("zzzz-nothing");
    await expect(page.getByText("Nothing matches")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();

    await page.getByRole("group", { name: "Filter by category" }).getByRole("button", { name: "Lighting" }).click();
    const lighting = await cards.count();
    expect(lighting).toBeGreaterThan(0);
    expect(lighting).toBeLessThan(total);
  });

  test("adds an item with a live deposit preview, rejects a duplicate serial, edits it", async ({ page }) => {
    await signInHouse(page);
    await page.goto("/catalogue");
    await page.getByRole("button", { name: "Add item" }).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByRole("heading", { name: "Add item" })).toBeVisible();

    // validation first: submit empty
    await dlg.getByRole("button", { name: "Add item" }).click();
    await expect(dlg.getByText("Enter the item name")).toBeVisible();
    await dlg.getByLabel("Name").fill("x");
    await expect(dlg.getByText("Enter the item name")).toHaveCount(0); // clears as soon as it is edited

    await dlg.getByLabel("Name").fill(`E2E Lens ${RUN}`);
    await dlg.getByLabel("Category").selectOption("LENS");
    await dlg.getByLabel("Serial number").fill(`E2E-${RUN}`);
    await dlg.getByLabel("Value (₹)").fill("1,00,000");
    await dlg.getByLabel("Day rate (₹)").fill("2500");
    await expect(dlg.getByLabel("₹25,000")).toBeVisible(); // 25% of ₹1,00,000, rolled by the odometer
    await dlg.getByLabel("Components").fill("Lens\nFront cap\nRear cap");
    await shot(page, "catalogue-drawer-1440");
    await dlg.getByRole("button", { name: "Add item" }).click();
    await expect(page.getByText("Item added. You can add photos now.")).toBeVisible();
    await expect(dlg.getByRole("heading", { name: /Item added|Edit item/ })).toBeVisible();

    // second item, same serial
    await dlg.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Add item" }).click();
    await dlg.getByLabel("Name").fill(`E2E Lens dup ${RUN}`);
    await dlg.getByLabel("Category").selectOption("LENS");
    await dlg.getByLabel("Serial number").fill(`E2E-${RUN}`);
    await dlg.getByLabel("Value (₹)").fill("50000");
    await dlg.getByLabel("Day rate (₹)").fill("900");
    await dlg.getByLabel("Type").selectOption("FIXED");
    await dlg.getByLabel("Amount (₹)").fill("5000");
    await dlg.getByLabel("Components").fill("Lens");
    await dlg.getByRole("button", { name: "Add item" }).click();
    await expect(dlg.getByText("You already have an item with that serial number").first()).toBeVisible();
    await dlg.getByRole("button", { name: "Cancel" }).click();

    // it is in the list; edit the day rate
    await page.getByPlaceholder("Search name or serial").fill(`E2E Lens ${RUN}`);
    await page.getByRole("button", { name: new RegExp(`E2E Lens ${RUN}`) }).first().click();
    await expect(dlg.getByRole("heading", { name: "Edit item" })).toBeVisible();
    await dlg.getByLabel("Day rate (₹)").fill("2750");
    await dlg.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changes saved")).toBeVisible();
    const row = await db.item.findFirstOrThrow({ where: { serial: `E2E-${RUN}` } });
    expect(row.dayRateInrPaise).toBe(275000);
    expect(row.valueInrPaise).toBe(10000000);
    expect(row.depositRuleType).toBe("PERCENT_OF_VALUE");
    expect(row.qrCode).toMatch(/^SS-[0-9A-F]{10}$/);
  });

  test("uploads a photo to private storage, serves it signed only, and removes it", async ({ page }) => {
    const item = await makeItem();
    await signInHouse(page);
    await page.goto("/catalogue");
    await page.getByPlaceholder("Search name or serial").fill(item.name);
    await page.getByRole("button", { name: new RegExp(item.name) }).first().click();
    const dlg = page.getByRole("dialog");

    // a text file renamed .png is refused (content sniffing, not the extension)
    await dlg.locator('input[type="file"]').setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not an image at all") });
    await expect(dlg.getByText("Use a JPEG, PNG or WebP photo")).toBeVisible();

    await dlg.locator('input[type="file"]').setInputFiles({ name: "front.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByText("Photo added")).toBeVisible();
    await expect(dlg.getByRole("img", { name: "Item photo 1" })).toBeVisible();

    const after = await db.item.findUniqueOrThrow({ where: { id: item.id } });
    expect(after.photos).toHaveLength(1);
    expect(after.photos[0]).toMatch(new RegExp(`^houses/${item.houseId}/items/${item.id}/[0-9a-f-]+\\.png$`));

    // The bucket is private: the public URL for the same object must not serve it.
    const publicUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/item-photos/${after.photos[0]}`;
    const pub = await page.request.get(publicUrl);
    expect(pub.status()).not.toBe(200);

    await dlg.getByRole("button", { name: "Remove photo 1" }).click();
    await expect(dlg.getByRole("img", { name: "Item photo 1" })).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(async () => (await db.item.findUniqueOrThrow({ where: { id: item.id } })).photos.length, { timeout: 15_000 }).toBe(0);
  });

  test("another house cannot upload to or read this house's item", async ({ page, browser }) => {
    const item = await makeItem();
    // signed out
    const anon = await browser.newContext();
    const r0 = await anon.request.post("http://localhost:3100/api/uploads/item-photo", { multipart: { itemId: item.id, file: { name: "a.png", mimeType: "image/png", buffer: PNG } } });
    expect(r0.status()).toBe(403);
    await anon.close();
    // house 2's admin
    await signInHouse(page, 1);
    const r1 = await page.request.post("/api/uploads/item-photo", { multipart: { itemId: item.id, file: { name: "a.png", mimeType: "image/png", buffer: PNG } } });
    expect(r1.status()).toBe(404);
    // a creator is refused outright
    await page.context().clearCookies();
    await signInAs(page, "CREATOR", { nth: 0 });
    await page.waitForURL((u) => u.pathname === "/shoots");
    const r2 = await page.request.post("/api/uploads/item-photo", { multipart: { itemId: item.id, file: { name: "a.png", mimeType: "image/png", buffer: PNG } } });
    expect(r2.status()).toBe(403);
    expect((await page.goto("/catalogue"))?.status()).toBe(404); // a renter does not get the catalogue, and is not bounced either
  });

  test("QR label preview and print", async ({ page }) => {
    await signInHouse(page);
    await page.goto("/catalogue");
    await page.evaluate(() => { (window as unknown as { __printed: number }).__printed = 0; window.print = () => { (window as unknown as { __printed: number }).__printed++; }; });
    await page.getByRole("button", { name: /QR label for/ }).first().click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByRole("img", { name: /QR code SS-/ })).toBeVisible();
    await expect(dlg.locator(".print-label svg")).toBeVisible();
    await shot(page, "qr-label-1440");
    // Print media shows the label and nothing else.
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".print-label")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Catalogue" })).toBeHidden();
    await page.emulateMedia({ media: "screen" });
    await dlg.getByRole("button", { name: "Print label" }).click();
    expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  });

});

test.describe("calendar", () => {
  test("shows bookings, buffers and repairs, and blocks a conflicting drag", async ({ page }) => {
    await signInHouse(page);
    await page.goto("/calendar");
    await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeVisible();
    await expect(page.getByRole("button", { name: /SEED-1/ })).toBeVisible();
    await expect(page.getByText("Under repair").first()).toBeVisible();
    await expect(page.locator(".hatched").first()).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, "calendar-1440");

    // SEED-1 (item A) ends at day 3; SEED-2 starts at day 3 + 5 h. Dragging SEED-1 one day later runs into it.
    const bar = page.getByRole("button", { name: /SEED-1/ });
    const box = (await bar.boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 20 + 56, box.y + box.height / 2, { steps: 6 });
    await expect(bar.getByText("Not free")).toBeVisible();
    await expect(bar.locator("span").first()).toHaveClass(/bg-coral/);
    await shot(page, "calendar-conflict-1440");
    await page.mouse.up();
    await expect(page.getByText("This item is already booked for those dates.")).toBeVisible();
    // it snaps back and nothing was changed in the database
    await expect(bar.getByText("Not free")).toHaveCount(0);
    const rows = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "ItemReservation" r JOIN "Booking" b ON b.id = r."bookingId" WHERE b.code = 'SEED-1' AND lower(r.period) = b."pickupAt"`;
    expect(Number(rows[0].n)).toBe(1);
  });

  test("keyboard can preview a move and open details", async ({ page }) => {
    await signInHouse(page);
    await page.goto("/calendar");
    const bar = page.getByRole("button", { name: /SEED-1/ });
    await bar.focus();
    await page.keyboard.press("ArrowRight");
    await expect(bar.getByText("Not free")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(bar.getByText("Not free")).toHaveCount(0);
    await page.keyboard.press("Enter");
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByRole("heading", { name: "SEED-1" })).toBeVisible();
    await expect(dlg.getByText("Item held until")).toBeVisible();
    await shot(page, "calendar-detail-1440");
  });

  test("a free move reports free and week navigation works", async ({ page }) => {
    await signInHouse(page);
    await page.goto("/calendar");
    const bar = page.getByRole("button", { name: /SEED-5/ }); // item with no neighbours
    await bar.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(bar.getByText("Not free")).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(page.getByText("Those dates are free")).toBeVisible();
    const dates = page.getByRole("navigation", { name: "Change dates" });
    await dates.getByRole("link", { name: "Next week" }).click();
    await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}/);
    await dates.getByRole("link", { name: "Today" }).click();
    await expect(page).toHaveURL(/\/calendar\??$/);
  });

  test("screenshots and accessibility at 1440 and 360", async ({ page }) => {
    await signInHouse(page);
    for (const [name, w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/calendar");
      await page.getByRole("button", { name: /SEED-1/ }).waitFor();
      await page.waitForTimeout(500);
      await shot(page, `calendar-${name}`);
      await noOverflow(page, `calendar ${name}`);
      expect(await seriousAxe(page)).toEqual([]);
    }
  });
});

test("house shell: sidebar navigation reaches each page", async ({ page }) => {
  await signInHouse(page);
  for (const [label, path] of [["Calendar", "/calendar"], ["Catalogue", "/catalogue"], ["Today", "/today"]] as const) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  }
});
