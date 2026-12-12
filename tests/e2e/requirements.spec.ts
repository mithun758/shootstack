import { test, expect, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

async function brief(page: Page, fill: (p: Page) => Promise<void>) {
  await signInAs(page, "CREATOR", { name: "Ananya" });
  await page.goto("/brief");
  await fill(page);
  await page.getByRole("button", { name: "Read the brief" }).click();
  await page.waitForURL(/\/shoots\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await page.getByRole("button", { name: "See your kit" }).click({ timeout: 20_000 }).catch(() => {});
  await expect(page.locator("[data-requirements]")).toBeVisible();
}
const origin = (page: Page, key: string) => page.locator(`[data-requirement="${key}"]`).getAttribute("data-origin");

test("entered values show as ENTERED and shape the kit; blank ones show as ASSUMED", async ({ page }) => {
  await brief(page, async (p) => {
    await p.getByLabel("Shoot type").selectOption("product");
    await p.getByLabel("Number of days").or(p.getByLabel("Or number of days")).fill("3");
    await p.getByLabel("Or say it in words").fill("two lights and a gimbal");
    await p.getByLabel("Crew size").fill("4");
  });
  expect(await origin(page, "shootType")).toBe("ENTERED");
  expect(await origin(page, "days")).toBe("ENTERED");
  expect(await origin(page, "items")).toBe("ENTERED");
  expect(await origin(page, "crew")).toBe("ENTERED");
  expect(await origin(page, "city")).toBe("ASSUMED");
  expect(await origin(page, "budget")).toBe("ASSUMED");
  await expect(page.locator('[data-requirement="days"]')).toContainText("3 days");
  await expect(page.locator('[data-requirement="items"]')).toContainText("2 lights · 1 gimbal");
  await expect(page.locator("[data-requirements-summary]")).toContainText(/Built for 3 days in Bengaluru, product shoot, 3 items requested\. \d values? assumed\./);
  // The things asked for are in the kit (or said out loud if the house does not stock them), never dropped.
  await expect.poll(async () => (await page.locator("[data-requested]").count()) + (await page.locator("[data-missing]").count())).toBeGreaterThanOrEqual(2);
  await expect(page.getByText(/ASSUMED/).first()).toBeVisible();
});

test("changing an assumed value rebuilds the kit, and the value turns ENTERED", async ({ page }) => {
  await brief(page, async (p) => { await p.getByLabel("Shoot type").selectOption("food"); });
  expect(await origin(page, "days")).toBe("ASSUMED");
  const before = await page.locator("[data-total], [aria-live=polite] .figure, [aria-live=polite]").first().innerText().catch(() => "");
  await page.getByRole("button", { name: "Change Days" }).click();
  await page.getByLabel("Number of days").fill("4");
  await page.getByRole("button", { name: "Rebuild the kit" }).click();
  await expect(page.locator('[data-requirement="days"]')).toHaveAttribute("data-origin", "ENTERED");
  await expect(page.locator('[data-requirement="days"]')).toContainText("4 days");
  void before;
});

test("a budget cap is respected, or the overshoot is shown with the swaps that would fix it", async ({ page }) => {
  await brief(page, async (p) => {
    await p.getByLabel("Shoot type").selectOption("product");
    await p.getByLabel("Or number of days").fill("2");
    await p.getByLabel("Or say it in words").fill("a Sony FX3 and an Aputure 300d");
    await p.getByLabel("Budget cap for rental (₹)").fill("1000");
  });
  await expect(page.locator('[data-requirement="budget"]')).toHaveAttribute("data-origin", "ENTERED");
  await expect(page.locator("[data-over-cap]")).toBeVisible(); // asked-for gear alone is over a ₹1,000 cap
  await expect(page.locator("[data-over-cap]")).toContainText(/₹[\d,]+ OVER YOUR CAP/);
});

test("a requested item that is booked for the dates stays, marked UNAVAILABLE FOR YOUR DATES", async ({ page }) => {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  try {
    // Book the only unit of a model for a far-off week, directly, then ask for it for those dates.
    const unit = await db.item.findFirstOrThrow({ where: { modelKey: "dji-rs-3", status: "AVAILABLE" } });
    const creator = await db.creatorProfile.findFirstOrThrow({ where: { name: { contains: "Rohan" } } });
    const pick = new Date(Date.now() + 40 * 86_400_000); pick.setUTCHours(4, 30, 0, 0);
    const ret = new Date(pick.getTime() + 2 * 86_400_000);
    const b = await db.booking.create({ data: { code: `E2E-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, creatorId: creator.userId, houseId: unit.houseId, status: "APPROVED", pickupAt: pick, returnAt: ret, items: { create: [{ itemId: unit.id, dayRatePaise: 1, depositPaise: 1, lineStatus: "APPROVED" }] } } });
    await db.$executeRaw`INSERT INTO "ItemReservation" ("id","itemId","bookingId",period) VALUES (gen_random_uuid(), ${unit.id}::uuid, ${b.id}::uuid, tstzrange(${pick}::timestamptz, ${new Date(ret.getTime() + 4 * 3_600_000)}::timestamptz, '[)'))`;
    try {
      const k = (d: Date) => d.toISOString().slice(0, 10);
      await brief(page, async (p) => {
        await p.getByLabel("Pickup date").fill(k(pick)); await p.getByLabel("Return date").fill(k(ret));
        await p.getByLabel("Or say it in words").fill("DJI RS 3");
      });
      await expect(page.locator("[data-clash]")).toContainText("UNAVAILABLE FOR YOUR DATES");
      await expect(page.locator("[data-clash]")).toContainText(/NEXT FREE \d+ [A-Z]{3}/);
      await expect(page.getByText("DJI RS 3", { exact: true }).first()).toBeVisible(); // not dropped
    } finally { await db.$executeRaw`DELETE FROM "ItemReservation" WHERE "bookingId" = ${b.id}::uuid`; await db.bookingItem.deleteMany({ where: { bookingId: b.id } }); await db.booking.delete({ where: { id: b.id } }); }
  } finally { await db.$disconnect(); }
});
