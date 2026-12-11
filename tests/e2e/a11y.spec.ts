import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { cleanup, db, makeCreator, signInAs } from "./helpers";

/** WCAG 2.2 AA on every main screen, for every role, at desktop and phone width. */
const SCREENS: { role: "CREATOR" | "HOUSE_ADMIN" | "OPS" | "WAREHOUSE" | null; paths: string[] }[] = [
  { role: null, paths: ["/", "/login", "/signup"] },
  { role: "CREATOR", paths: ["/shoots", "/new-shoot", "/wallet"] },
  { role: "HOUSE_ADMIN", paths: ["/today", "/inbox", "/calendar", "/catalogue", "/concerns", "/passports", "/deposits"] },
  { role: "OPS", paths: ["/kyc-queue", "/kit-queue"] },
  { role: "WAREHOUSE", paths: ["/scan"] },
];
const WIDTHS = [[1440, 900], [360, 740]] as const;

test.beforeAll(async () => { await cleanup(); });
test.afterAll(async () => { await cleanup(); await db.$disconnect(); });

async function serious(page: Page, rules?: string[]) {
  let b = new AxeBuilder({ page });
  if (rules) b = b.withRules(rules);
  const r = await b.analyze();
  return r.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

/** Controls smaller than the minimum, ignoring what a person cannot tap: hidden, screen-reader-only, inline links and the dev toolbar. */
async function tooSmall(page: Page, min: number) {
  return page.evaluate((min) => {
    const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=checkbox], [role=radio], [role=switch], [role=tab], [role=option]';
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest("nextjs-portal, [data-nextjs-toast], [data-nextjs-dialog]")) continue;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (cs.display === "inline" && el.tagName === "A") continue; // a link in a sentence
      // A checkbox, radio or file input is tapped through its label.
      const target = el instanceof HTMLInputElement && ["checkbox", "radio", "file"].includes(el.type) ? el.closest("label") ?? el : el;
      if (target instanceof HTMLInputElement && target.type === "file") continue;
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.width <= 1 || r.height <= 1) continue; // sr-only
      if (Math.min(r.width, r.height) < min - 0.5) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  }, min);
}

async function focusRingsVisible(page: Page, stops = 6) {
  const bad: string[] = [];
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (let i = 0; i < stops; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      // The dev overlay is not ours; a date field rings its parts and the browser draws the picker icon.
      if (!el || el === document.body || el.tagName.toLowerCase() === "nextjs-portal" || (el instanceof HTMLInputElement && el.type === "date")) return null;
      // A visually hidden control shows its ring on the label around it.
      const holder = el.getBoundingClientRect().width <= 1 ? el.closest("label") ?? (el.previousElementSibling as HTMLElement | null) ?? el : el;
      const cs = getComputedStyle(holder);
      return { label: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 24)}"`, ring: cs.boxShadow !== "none" || (cs.outlineStyle !== "none" && cs.outlineWidth !== "0px") };
    });
    if (info && !info.ring) bad.push(info.label);
  }
  return bad;
}

for (const group of SCREENS) {
  test(`${group.role ?? "public"}: every main screen passes at 1440 and 360`, async ({ browser }) => {
    test.setTimeout(600_000);
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    if (group.role === "CREATOR") { const c = await makeCreator("ACTIVE", "Sweep"); await signInAs(page, "CREATOR", { name: c.name }); }
    else if (group.role) await signInAs(page, group.role);
    const failures: string[] = [];
    for (const path of group.paths) for (const [w, h] of WIDTHS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(path);
      await expect(page.getByRole("main")).toHaveCount(1);
      await page.waitForTimeout(500);
      // data in, and every entrance finished (a shimmer that loops is not an entrance)
      await page.waitForFunction(() => document.getAnimations().every((a) => a.effect?.getTiming().iterations === Infinity || a.playState !== "running"), null, { timeout: 8000 }).catch(() => {});
      const where = `${path} @${w}`;
      const v = await serious(page);
      if (v.length) failures.push(`${where} axe: ${v.join(" ; ")}`);
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) failures.push(`${where} scrolls sideways`);
      const h1 = await page.locator("h1").count();
      if (h1 !== 1) failures.push(`${where} has ${h1} h1 headings`);
      const small = await tooSmall(page, group.role === "WAREHOUSE" ? 56 : 44);
      if (small.length) failures.push(`${where} targets under ${group.role === "WAREHOUSE" ? 56 : 44}px: ${small.slice(0, 6).join(", ")}${small.length > 6 ? ` (+${small.length - 6})` : ""}`);
      if (w === 1440) {
        const rings = await focusRingsVisible(page);
        if (rings.length) failures.push(`${where} no visible focus: ${rings.join(", ")}`);
      }
    }
    expect(failures).toEqual([]);
    await ctx.close();
  });
}

test("the light theme is as readable as the dark one on the main screens", async ({ browser }) => {
  test.setTimeout(300_000);
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  const failures: string[] = [];
  for (const [role, paths] of [[null, ["/login", "/signup"]], ["HOUSE_ADMIN", ["/today", "/inbox", "/catalogue", "/concerns"]]] as const) {
    if (role) await signInAs(page, role);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("main")).toHaveCount(1);
      await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
      await page.waitForTimeout(700);
      const v = await serious(page, ["color-contrast"]);
      if (v.length) failures.push(`${path} light: ${v.join(" ; ")}`);
    }
  }
  expect(failures).toEqual([]);
  await ctx.close();
});

test("reduced motion: nothing that moves lasts longer than a 120 ms fade, and nothing loops", async ({ browser }) => {
  test.setTimeout(300_000);
  const ctx = await browser.newContext({ reducedMotion: "reduce" }); const page = await ctx.newPage();
  const seen: { name: string; duration: number; iterations: number }[] = [];
  const sample = async (ms: number) => {
    const found = await page.evaluate(async (ms) => {
      const out: { name: string; duration: number; iterations: number }[] = [];
      const end = performance.now() + ms;
      while (performance.now() < end) {
        for (const a of document.getAnimations()) { const t = a.effect?.getTiming(); if (t) out.push({ name: `${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? "waapi"} on ${(a.effect as KeyframeEffect | null)?.target?.tagName?.toLowerCase() ?? "?"} [${Object.keys((a.effect as KeyframeEffect | null)?.getKeyframes()[0] ?? {}).filter((k) => !["offset","easing","composite","computedOffset"].includes(k)).join(",")}] ${(a.effect as KeyframeEffect | null)?.target instanceof HTMLElement ? ((a.effect as KeyframeEffect).target as HTMLElement).className.toString().slice(0, 40) : ""}`, duration: Number(t.duration), iterations: Number(t.iterations) }); }
        await new Promise((r) => requestAnimationFrame(r));
      }
      return out;
    }, ms);
    seen.push(...found);
  };

  await page.goto("/design/legacy");
  await sample(300);
  await page.getByRole("button", { name: "Replay all" }).first().click(); await sample(1800);
  await page.getByRole("button", { name: "Match" }).first().click(); await sample(600);
  await page.getByRole("button", { name: "Mismatch" }).first().click(); await sample(600);
  await page.getByRole("button", { name: "Modal" }).first().click(); await sample(700);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Drawer" }).first().click(); await sample(700);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Load 1.5 s" }).first().click(); await sample(900);
  await signInAs(page, "HOUSE_ADMIN");
  await page.goto("/today"); await sample(900);
  await page.getByRole("button", { name: /^Notifications/ }).click(); await sample(700);
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+k"); await sample(700);

  const tooLong = seen.filter((a) => a.duration > 125 || !Number.isFinite(a.iterations) || a.iterations > 1);
  expect([...new Set(tooLong.map((a) => `${a.name}: ${Math.round(a.duration)}ms x${a.iterations}`))]).toEqual([]);
  await ctx.close();
});
