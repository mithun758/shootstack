/**
 * Measures the production build the way a mid-range phone on a slow connection would see it:
 * 4x CPU slowdown, 1.6 Mbps down, 750 kbps up, 150 ms latency (the Lighthouse "slow 4G" mobile profile).
 *
 *   NEXT_DIST_DIR=.next-perf next build && PERF_DEV_AUTH=1 next start -p 3200   (against any database)
 *   PERF_BASE=http://localhost:3200 tsx scripts/perf.ts
 *
 * Budgets: LCP under 2.0 s, INP under 200 ms, CLS under 0.1.
 */
import fs from "node:fs";
import { chromium, type Browser, type BrowserContext, type CDPSession, type Page } from "@playwright/test";

const BASE = process.env.PERF_BASE ?? "http://localhost:3200";
const RUNS = Number(process.env.PERF_RUNS ?? 3);
const BUDGET = { lcp: 2000, inp: 200, cls: 0.1 };
const MOBILE = { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 12; Moto G Power) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36" };

type Role = "CREATOR" | "HOUSE_ADMIN" | "OPS" | "WAREHOUSE" | null;
interface Target { path: string; role: Role; label: string; interact?: (p: Page) => Promise<void> }

const click = (name: RegExp | string, role: "button" | "link" = "button") => async (p: Page) => { await p.getByRole(role, { name }).first().click({ timeout: 8000 }); await p.waitForTimeout(500); };
const targets: Target[] = [
  { path: "/", role: null, label: "Landing", interact: async (p) => { await p.evaluate(() => document.querySelector("#kits")?.scrollIntoView()); await p.waitForTimeout(500); await p.locator('[data-kit="interview"]').click(); await p.waitForTimeout(900); await p.locator('[data-kit="food"]').click(); await p.waitForTimeout(900); } },
  { path: "/login", role: null, label: "Sign in", interact: click(/./) },
  { path: "/signup", role: null, label: "Sign up", interact: async (p) => { await p.getByRole("checkbox").first().click(); await p.getByLabel("Full name").click(); await p.keyboard.type("Test", { delay: 40 }); await p.waitForTimeout(400); } },
  { path: "/shoots", role: "CREATOR", label: "Creator: shoots", interact: click(/Alerts/) },
  { path: "/wallet", role: "CREATOR", label: "Creator: deposits" },
  { path: "/today", role: "HOUSE_ADMIN", label: "House: today", interact: async (p) => { await p.locator("section button").first().click({ timeout: 8000 }); await p.waitForTimeout(600); } },
  { path: "/inbox", role: "HOUSE_ADMIN", label: "House: inbox" },
  { path: "/calendar", role: "HOUSE_ADMIN", label: "House: calendar" },
  { path: "/catalogue", role: "HOUSE_ADMIN", label: "House: catalogue", interact: async (p) => { await p.getByPlaceholder("Search name or serial").fill("sony"); await p.waitForTimeout(400); await p.getByRole("button", { name: "Table view" }).click(); } },
  { path: "/concerns", role: "HOUSE_ADMIN", label: "House: returns" },
  { path: "/passports", role: "HOUSE_ADMIN", label: "House: passports" },
  { path: "/deposits", role: "HOUSE_ADMIN", label: "House: deposits" },
  { path: "/kyc-queue", role: "OPS", label: "Ops: KYC queue" },
  { path: "/kit-queue", role: "OPS", label: "Ops: kit queue" },
  { path: "/scan", role: "WAREHOUSE", label: "Warehouse: scan", interact: async (p) => { await p.locator("main button, [class*=min-h]").first().click({ timeout: 8000 }).catch(() => {}); await p.waitForTimeout(500); } },
];

const INIT = `
  window.__vitals = { lcp: 0, cls: 0, inp: 0, fcp: 0 };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__vitals.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__vitals.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__vitals.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
  // Worst interaction: the slowest tap, key press or click from input to the next paint.
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) window.__vitals.inp = Math.max(window.__vitals.inp, e.duration); }).observe({ type: 'event', durationThreshold: 16, buffered: true });
`;

async function signIn(browser: Browser, role: Exclude<Role, null>) {
  const ctx = await browser.newContext(); // unthrottled: signing in is not what is being measured
  const p = await ctx.newPage();
  // The real path: number, then the fixed test code (the server must have OTP_TEST_NUMBERS=+919000* and be in dev or demo).
  const phone = { CREATOR: "9000000011", HOUSE_ADMIN: "9000000002", OPS: "9000000001", WAREHOUSE: "9000000003" }[role] ?? "9000000011";
  await p.goto(`${BASE}/login`);
  await p.getByLabel("Mobile number").fill(phone);
  await p.getByRole("button", { name: "Send code" }).click();
  await p.getByLabel("One-time code").fill("123456");
  await p.getByRole("button", { name: "Verify" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  const state = await ctx.storageState();
  await ctx.close();
  return state;
}

async function measure(browser: Browser, t: Target, state: Awaited<ReturnType<typeof signIn>> | undefined) {
  const ctx: BrowserContext = await browser.newContext({ ...MOBILE, ...(state ? { storageState: state } : {}) });
  await ctx.addInitScript(INIT);
  const p = await ctx.newPage();
  const cdp: CDPSession = await ctx.newCDPSession(p);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await p.goto(`${BASE}${t.path}`, { waitUntil: "load", timeout: 90_000 });
  // A number for the wrong page is worse than no number: refuse it.
  if (new URL(p.url()).pathname !== t.path) throw new Error(`${t.path} redirected to ${new URL(p.url()).pathname}. Is the session valid?`);
  await p.waitForTimeout(2500); // let late content and layout settle
  const nav = await p.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const js = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((r) => r.initiatorType === "script" || r.name.endsWith(".js")).reduce((s, r) => s + (r.encodedBodySize || r.transferSize || 0), 0);
    return { ttfb: n.responseStart, dcl: n.domContentLoadedEventEnd, js };
  });
  // Paint and layout shift are read before any interaction. Movement caused by the test's own typing and clicking is not page-load shift.
  const loaded = await p.evaluate(() => ({ ...(window as unknown as { __vitals: { lcp: number; cls: number; fcp: number } }).__vitals }));
  // Every screen gets at least one real tap, so INP is measured everywhere and never reads as a free 0.
  const tap = t.interact ?? (async (pg: Page) => {
    const bell = pg.getByRole("button", { name: /^Alerts/ });
    if (await bell.count()) await bell.first().click({ timeout: 8000 });
    else await pg.locator("main button, main a[href]").first().click({ timeout: 8000, noWaitAfter: true });
    await pg.waitForTimeout(600);
  });
  await tap(p).catch((e) => console.error(`  (no interaction on ${t.label}: ${String(e).split("\n")[0]})`));
  await p.waitForTimeout(800);
  const after = (await p.evaluate(() => (window as unknown as { __vitals: { inp: number } }).__vitals));
  const v = { lcp: loaded.lcp, cls: loaded.cls, fcp: loaded.fcp, inp: after.inp };
  await ctx.close();
  return { ...v, ...nav };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function main() {
  const browser = await chromium.launch();
  const states = new Map<Role, Awaited<ReturnType<typeof signIn>>>();
  for (const r of ["CREATOR", "HOUSE_ADMIN", "OPS", "WAREHOUSE"] as const) states.set(r, await signIn(browser, r));
  const rows: { label: string; path: string; lcp: number; fcp: number; ttfb: number; inp: number; cls: number; js: number }[] = [];
  for (const t of targets.filter((t) => !process.env.PERF_ONLY || t.label === process.env.PERF_ONLY)) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await measure(browser, t, t.role ? states.get(t.role) : undefined));
    rows.push({ label: t.label, path: t.path, lcp: median(runs.map((r) => r.lcp)), fcp: median(runs.map((r) => r.fcp)), ttfb: median(runs.map((r) => r.ttfb)), inp: median(runs.map((r) => r.inp)), cls: median(runs.map((r) => r.cls)), js: median(runs.map((r) => r.js)) });
    const r = rows.at(-1)!;
    console.log(`${r.label.padEnd(22)} LCP ${String(Math.round(r.lcp)).padStart(5)} ms  FCP ${String(Math.round(r.fcp)).padStart(5)}  TTFB ${String(Math.round(r.ttfb)).padStart(5)}  INP ${String(Math.round(r.inp)).padStart(4)} ms  CLS ${r.cls.toFixed(3)}  JS ${Math.round(r.js / 1024)} kB`);
  }
  await browser.close();
  const pass = (r: (typeof rows)[number]) => r.lcp <= BUDGET.lcp && r.inp <= BUDGET.inp && r.cls <= BUDGET.cls;
  const md = [
    `# Performance`, ``, `Profile: Android phone (360 px), 4x CPU slowdown, 1.6 Mbps down, 150 ms latency. Production build, cold cache, median of ${RUNS} runs.`,
    `Budgets: LCP < ${BUDGET.lcp} ms, INP < ${BUDGET.inp} ms, CLS < ${BUDGET.cls}.`, ``,
    `| Screen | LCP | FCP | TTFB | INP | CLS | JS | Result |`, `|---|---:|---:|---:|---:|---:|---:|---|`,
    ...rows.map((r) => `| ${r.label} | ${Math.round(r.lcp)} ms | ${Math.round(r.fcp)} ms | ${Math.round(r.ttfb)} ms | ${Math.round(r.inp)} ms | ${r.cls.toFixed(3)} | ${Math.round(r.js / 1024)} kB | ${pass(r) ? "pass" : "over budget"} |`),
  ].join("\n");
  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(process.env.PERF_OUT ?? "docs/performance.md", md + "\n");
  console.log(`\n${rows.filter(pass).length} of ${rows.length} screens within budget`);
}
main();
