import { test, expect, type Page } from "@playwright/test";
import { hashPhone } from "../../lib/auth/otp";
import { cleanup, db, makeCreator, phoneFor, seriousAxe, signInAs, signInWithPhone, TEST_CODE } from "./helpers";

test.beforeAll(async () => { await cleanup(); });
test.afterAll(async () => { await cleanup(); await db.$disconnect(); });

const digits = (e164: string) => e164.replace(/^\+91/, "");
async function toCodeStep(page: Page, e164: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Mobile number").fill(digits(e164));
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("One-time code")).toBeVisible();
}

test("signed out, every app route sends you to sign in and brings you back", async ({ page }) => {
  for (const path of ["/shoots", "/wallet", "/brief", "/inbox", "/orders", "/today", "/catalogue"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/%/g, "%")}$`));
  }
  const c = await makeCreator("ACTIVE", "Back");
  await page.goto("/wallet");
  await expect(page).toHaveURL(/\/login\?next=%2Fwallet$/);
  await signInWithPhone(page, await phoneFor("CREATOR", { name: c.name }), "/wallet");
  await expect(page).toHaveURL(/\/wallet$/);
  await expect(page.getByRole("heading", { level: 1, name: "Deposits" })).toBeVisible();
});

test("public routes need no sign-in", async ({ page }) => {
  for (const path of ["/", "/login", "/signup"]) { expect((await page.goto(path))?.status(), path).toBe(200); await expect(page).toHaveURL(new RegExp(`${path === "/" ? "/$" : path}$`)); }
});

test("each role lands on its own home, and only there", async ({ browser }) => {
  const renter = await (await browser.newContext()).newPage();
  await signInAs(renter, "CREATOR", { nth: 0 });
  await expect(renter).toHaveURL(/\/shoots$/);
  const admin = await (await browser.newContext()).newPage();
  await signInAs(admin, "HOUSE_ADMIN");
  await expect(admin).toHaveURL(/\/inbox$/); // /orders, which is the inbox until the orders screen replaces it
  // already signed in: the sign-in page is not for you
  await renter.goto("/login"); await expect(renter).toHaveURL(/\/shoots$/);
  await admin.goto("/signup"); await expect(admin).toHaveURL(/\/(inbox|orders)$/);
});

test("the wrong role gets a 404 that shows nothing of the page", async ({ browser }) => {
  const renter = await (await browser.newContext()).newPage();
  await signInAs(renter, "CREATOR", { nth: 0 });
  for (const path of ["/inbox", "/orders", "/today", "/catalogue", "/calendar", "/passports", "/deposits", "/scan", "/kyc-queue", "/kit-queue", "/concerns"]) {
    const r = await renter.goto(path);
    expect(r?.status(), path).toBe(404);
    const body = await renter.content();
    for (const leak of ["Frame & Flare", "Rohan Mehta", "Meera Iyer", "SEED-", "Lensworks", "Northlight"]) expect(body, `${path} leaked ${leak}`).not.toContain(leak);
  }
  const admin = await (await browser.newContext()).newPage();
  await signInAs(admin, "HOUSE_ADMIN");
  for (const path of ["/shoots", "/wallet", "/brief"]) expect((await admin.goto(path))?.status(), path).toBe(404);
});

test("only a path on this site is ever followed after sign-in", async ({ browser }) => {
  for (const next of ["https://evil.example/x", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
    const p = await (await browser.newContext()).newPage();
    await signInWithPhone(p, "+919000000011", next);
    await expect(p, next).toHaveURL(/localhost:3100\/shoots$/);
  }
});

test("wrong codes are counted, five lock the code, and a new one can be asked for after a minute", async ({ page }) => {
  await db.otpChallenge.deleteMany({ where: { phoneHash: hashPhone("+919000000012") } }); // a clean slate for this number
  await toCodeStep(page, "+919000000012");
  const code = page.getByLabel("One-time code");
  await code.fill("000000"); await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("That code is not right. 4 left.");
  for (let i = 0; i < 3; i++) { await code.fill("111111"); await page.getByRole("button", { name: "Verify" }).click(); await expect(page.locator('p[role="alert"]')).toContainText(/not right|Too many/); }
  await code.fill("222222"); await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("Too many tries");
  await code.fill(TEST_CODE); await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("Too many tries"); // even the right code is refused once locked
  await expect(page.getByRole("button", { name: /Resend in 00:\d\d/ })).toBeDisabled(); // and a live countdown says when to ask again
  await expect(page).toHaveURL(/\/login/);
  expect(await seriousAxe(page)).toEqual([]);
});

test("a number with no account sees exactly what a number with one sees, and gets nowhere", async ({ page }) => {
  await toCodeStep(page, "+919000999999");
  await expect(page.getByText(/Code sent to \+91 90••••9999/)).toBeVisible();
  await page.getByLabel("One-time code").fill(TEST_CODE); await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.locator('p[role="alert"]')).toContainText("That code did not work");
  await expect(page).toHaveURL(/\/login/);
});

test("sign out is a mono link in the nav, and it works", async ({ page }) => {
  await signInAs(page, "CREATOR", { nth: 0 });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/shoots");
  await expect(page).toHaveURL(/\/login\?next=%2Fshoots$/);
});

test("demo entry: two ruled rows that sign in through the real code check", async ({ browser }) => {
  const p = await (await browser.newContext()).newPage();
  await p.goto("/login");
  const rows = p.locator("[data-demo-entry]").getByRole("button");
  await expect(rows).toHaveCount(2);
  await rows.filter({ hasText: "demo admin" }).click();
  await p.waitForURL(/\/inbox$/); // /orders first, which is the inbox until the orders screen replaces it
  await p.getByRole("button", { name: "Sign out" }).dispatchEvent("click"); // the dev badge can sit over the corner button
  await p.waitForURL(/\/login$/);
  await p.locator("[data-demo-entry]").getByRole("button", { name: /demo renter/ }).click();
  await p.waitForURL(/\/shoots$/);
  expect(await db.otpChallenge.count({ where: { consumedAt: { not: null }, createdAt: { gt: new Date(Date.now() - 120_000) } } })).toBeGreaterThanOrEqual(2); // each went through a challenge
});

test("the sign-in and sign-up screens: no sideways scroll, no serious violations, at all three widths", async ({ page }) => {
  for (const path of ["/login", "/signup"]) for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(path); await page.waitForTimeout(1300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), `${path} ${w}`).toBe(false);
    expect(await seriousAxe(page), `${path} ${w}`).toEqual([]);
  }
});
