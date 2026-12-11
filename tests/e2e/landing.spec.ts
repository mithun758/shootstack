import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { seriousAxe } from "./helpers";

const WIDTHS = [[1440, 900], [1024, 768], [390, 844]] as const;
const SECTIONS = ["top", "proof", "how", "passport", "kits", "specs", "start"];

async function scrollThrough(page: Page) {
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const h = await page.evaluate(() => window.innerHeight);
  for (let y = 0; y < total; y += Math.round(h * 0.5)) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(120); }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(1800);
}

for (const [w, h] of WIDTHS) {
  test(`landing at ${w}: all seven sections, no sideways scroll, no serious axe violations, nothing left hidden`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    for (const id of SECTIONS) await expect(page.locator(`#${id}`)).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await scrollThrough(page);
    // every reveal fired, including the last stretch of the page
    const hidden = await page.evaluate(() => [...document.querySelectorAll("[data-reveal]:not(.in)")].map((e) => `${e.tagName.toLowerCase()}[${e.getAttribute("data-reveal")}] ${(e.textContent ?? "").trim().slice(0, 24)}`));
    expect(hidden).toEqual([]);
    expect(await seriousAxe(page)).toEqual([]);
  });
}

test("the poster word: two layers, the second O alone in front of the camera", async ({ page }) => {
  await page.goto("/");
  const layers = page.locator(".hero .poster");
  await expect(layers).toHaveCount(2);
  const info = await layers.evaluateAll((els) => els.map((el) => ({ z: getComputedStyle(el).zIndex, visible: [...el.querySelectorAll("span")].map((s) => getComputedStyle(s).visibility === "visible" ? s.textContent : "").join("") })));
  const sorted = [...info].sort((a, b) => Number(a.z) - Number(b.z));
  expect(sorted[0]).toMatchObject({ z: "1", visible: "SHOT" });
  expect(sorted[1]).toMatchObject({ z: "3", visible: "O" });
  expect(await page.locator(".hero .subject").evaluate((el) => getComputedStyle(el).zIndex)).toBe("2");
  // the three spec lines come from the demo world, and are marked as demo data
  await expect(page.locator(".hero")).toContainText("Items listed");
  await expect(page.locator(".hero")).toContainText("Demo data");
});

test("the hero fills the first screen below the nav, and the word and camera part on scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.waitForTimeout(1500);
  const box = await page.locator(".hero").boundingBox();
  expect(box!.y).toBe(64);
  expect(box!.height).toBeGreaterThanOrEqual(836); expect(box!.height).toBeLessThan(900); // nav-high gap only: no taller than the screen
  const before = await page.locator(".hero .subject-in").evaluate((el) => getComputedStyle(el).transform);
  await page.evaluate(() => window.scrollTo(0, 300)); await page.waitForTimeout(400);
  const after = await page.locator(".hero .subject-in").evaluate((el) => getComputedStyle(el).transform);
  expect(after).not.toBe(before);
});

test("the pinned stage: the readout tells the truth about the ring", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  for (const f of [0.1, 0.5, 0.9]) {
    await page.evaluate((fr) => { const el = document.querySelector("#how") as HTMLElement; window.scrollTo(0, el.offsetTop + (el.offsetHeight - window.innerHeight) * fr); }, f);
    await page.waitForTimeout(700);
    const { text, rot } = await page.evaluate(() => ({ text: document.querySelector(".how-readout")!.textContent!, rot: getComputedStyle(document.querySelector("#how")!).getPropertyValue("--rot") }));
    const angle = Number(text.match(/([\d.]+)°/)![1]);
    expect(angle).toBeCloseTo(Number(rot.replace("deg", "")), 0);
    expect(angle).toBeCloseTo(f * 360, -1);
    const step = Number(text.slice(0, 2));
    expect(step).toBe(Math.min(5, Math.floor(f * 5) + 1));
  }
});

test("the kit picker repaints the section, and every pairing keeps its contrast", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator("#kits").scrollIntoViewIfNeeded();
  const seen = new Set<string>();
  for (const kit of ["product", "interview", "travel vlog", "food"]) {
    await page.locator(`[data-kit="${kit}"]`).click();
    await page.waitForTimeout(900); // the repaint is 0.7 s
    const s = await page.locator("#kits").evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }));
    seen.add(s.bg);
    const items = Number((await page.locator("#kits span.fig").first().getAttribute("aria-label")) ?? "0");
    expect(items).toBeGreaterThan(3);
    await expect(page.locator("#kits")).toContainText("Demo data");
    expect(await new AxeBuilder({ page }).include("#kits").withRules(["color-contrast"]).analyze().then((r) => r.violations.map((v) => v.id))).toEqual([]);
  }
  expect(seen.size).toBe(4);
});

test("reduced motion: the page is simply finished, with all five steps in a column and no pin", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.classList.contains("js"))).toBe(false);
  expect(await page.locator("[data-reveal]").evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity === "0").length)).toBe(0);
  const steps = page.locator(".how-step");
  await expect(steps).toHaveCount(5);
  for (let i = 0; i < 5; i++) await expect(steps.nth(i)).toBeVisible();
  expect(await page.locator(".how-stage").evaluate((el) => getComputedStyle(el).position)).toBe("relative");
  expect(await page.locator("#start .wordmark").evaluate((el) => getComputedStyle(el).clipPath)).toBe("none");
  expect(await seriousAxe(page)).toEqual([]);
  await ctx.close();
});

test("the facts on the page are the ones computed from the build", async ({ page }) => {
  await page.goto("/");
  const specs = page.locator("#specs");
  await expect(specs.getByRole("term")).toHaveCount(24);
  for (const [k, v] of [["Late-fee grace", "60 MIN"], ["Buffer after each return", "4 H"], ["Deposit states", "4"], ["Passport entries", "APPEND ONLY"]]) {
    await expect(specs.locator("div", { has: page.getByText(k, { exact: true }) }).first()).toContainText(v);
  }
  await expect(page.locator("body")).not.toContainText("UNVERIFIED");
});
