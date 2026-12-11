import { test, expect, type Page } from "@playwright/test";
import { addDays, format } from "date-fns";
import fs from "node:fs";
import { cleanup, db, makeCreator, signInAs } from "./helpers";

/**
 * Renter and admin, in two windows, signed in through the real code check. Every change one makes has to show up for the
 * other within E2E_LIVE_MS, with no reload. The server is started with NEXT_PUBLIC_LIVE_POLL_MS=1500 for this run.
 * This file covers the rows of the event map the renter and the current admin screens can drive; the rest (scanning,
 * inspection, concerns) join it when the admin handover screens land.
 */
const LIVE_MS = Number(process.env.E2E_LIVE_MS ?? 3000);
const SHOTS = "screenshots/redesign-3b";
test.use({ video: process.env.E2E_VIDEO === "0" ? "off" : "on" });
test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); await cleanup(); });
test.afterAll(async () => { await cleanup(); await db.$disconnect(); });

const inr = (p: number) => `₹${new Intl.NumberFormat("en-IN").format(p / 100)}`;
/** How long a change took to appear, and a failure that says so. */
async function within(label: string, what: () => Promise<unknown>, started = Date.now()) {
  await what();
  const took = Date.now() - started;
  console.log(`LIVE ${label}: ${took} ms`);
  expect(took, `${label} took ${took} ms, over ${LIVE_MS} ms`).toBeLessThan(LIVE_MS);
}
async function pickDate(page: Page, d: Date) {
  for (let i = 0; i < 6; i++) {
    const b = page.getByRole("button", { name: format(d, "d MMMM"), exact: true });
    if (await b.count()) return b.click();
    await page.getByRole("button", { name: "Next month" }).click();
  }
}

test("a renter and an admin watch each other's changes happen", async ({ browser }) => {
  test.setTimeout(420_000);
  const c = await makeCreator("ACTIVE", "Live");
  const renter = await (await browser.newContext({ recordVideo: process.env.E2E_VIDEO === "0" ? undefined : { dir: "test-results/connected-video", size: { width: 1280, height: 720 } } })).newPage();
  const adminCtx = await browser.newContext({ recordVideo: process.env.E2E_VIDEO === "0" ? undefined : { dir: "test-results/connected-video", size: { width: 1280, height: 720 } } });
  const admin = await adminCtx.newPage();
  await signInAs(renter, "CREATOR", { name: c.name });
  await signInAs(admin, "HOUSE_ADMIN");
  await admin.goto("/inbox");
  await expect(admin.getByRole("heading", { name: "Inbox" }).first()).toBeVisible();
  await expect(admin.locator('[data-ready="true"]')).toBeVisible();

  // renter: brief → kit → dates → "send to my agency" → place the order
  await renter.goto("/brief");
  await renter.getByRole("button", { name: /Aurora serum launch/ }).click();
  await renter.getByRole("button", { name: "See your kit" }).click({ timeout: 30_000 });
  await expect(renter.getByRole("heading", { level: 1, name: "Your kit." })).toBeVisible();
  await expect(renter.locator("section[aria-labelledby='kit-h']")).toHaveAttribute("data-saving", "false");
  await renter.getByRole("button", { name: "Continue to dates" }).click();
  const from = addDays(new Date(), 85), to = addDays(from, 2);
  await pickDate(renter, from); await pickDate(renter, to);
  await renter.getByText("Send to my agency", { exact: true }).click();
  await renter.getByRole("button", { name: "Place order" }).click();
  await expect(renter.getByRole("heading", { level: 1, name: "Order placed." })).toBeVisible({ timeout: 30_000 });

  // 3 · the order appears for the admin, in place
  await within("order placed → admin inbox", () => expect(admin.getByRole("button", { name: new RegExp(c.name) })).toBeVisible({ timeout: LIVE_MS }));
  await admin.screenshot({ path: `${SHOTS}/live-admin-inbox.png` });

  // 4 · the admin approves; the renter's tracker moves
  await admin.getByRole("button", { name: new RegExp(c.name) }).click();
  await expect(admin.getByRole("heading", { name: c.name })).toBeVisible();
  await admin.keyboard.press("a");
  await expect(admin.getByText(`Approved. Dates are held for ${c.name}.`)).toBeVisible();
  await within("approved → renter tracker", () => expect(renter.getByRole("heading", { level: 1, name: "Approved." })).toBeVisible({ timeout: LIVE_MS }));
  await expect(renter.locator("li[aria-current=step]")).toContainText("Funded");

  // 5 · the renter sends the agency a link
  await renter.getByRole("button", { name: "Send to my agency" }).click();
  const link = await renter.getByLabel("Payment link for your agency").inputValue();
  expect(link).toMatch(/\/pay\/[A-Za-z0-9_-]{32}$/);

  // 6 · the agency pays through the public page; the renter sees it without a reload
  const agencyCtx = await browser.newContext(); const agency = await agencyCtx.newPage();
  await agency.goto(link);
  await agency.getByRole("button", { name: "Fund shoot" }).click();
  await agency.waitForURL(/\/pay\/simulate\/sim_plink_/);
  const rental = (await agency.getByRole("button", { name: /^Pay ₹[\d,]+ \(test\)$/ }).innerText()).match(/₹[\d,]+/)![0];
  await agency.getByRole("button", { name: `Pay ${rental} (test)` }).click();
  await agency.waitForURL(/\?paid=1$/);
  await within("agency paid → renter funding panel", () => expect(renter.getByText("Paid", { exact: true }).first()).toBeVisible({ timeout: LIVE_MS }));
  await agencyCtx.close();

  // the renter pays the deposit: both paid, so the booking is funded for both of them
  const dep = (await renter.getByRole("button", { name: /^Pay deposit ₹/ }).innerText()).match(/₹[\d,]+/)![0];
  await renter.getByRole("button", { name: `Pay deposit ${dep}` }).click();
  await renter.getByRole("dialog").getByRole("button", { name: "Pay (test)" }).click();
  await expect(renter.getByRole("heading", { level: 1, name: "Funded." })).toBeVisible({ timeout: 30_000 });
  expect(await db.booking.count({ where: { creatorId: c.id, status: "FUNDED" } })).toBe(1);
  await renter.screenshot({ path: `${SHOTS}/live-renter-funded.png`, fullPage: true });
  void inr;
  await adminCtx.close();
});
