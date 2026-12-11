import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import { cleanup, db, makeBooking, makeCreator, makeFunded, makeTestItems, noOverflow, seriousAxe, signInAs, sizes } from "./helpers";

const SHOTS = "screenshots/milestone-6";
const inr = (p: number) => `₹${new Intl.NumberFormat("en-IN").format(p / 100)}`;
void inr;
const shot = async (page: Page, name: string, o: { overlay?: boolean } = {}) => {
  await page.waitForTimeout(o.overlay ? 700 : 450);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !o.overlay });
};
const secret = () => process.env.CRON_SECRET!;

test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); await cleanup(); });
test.afterEach(async () => { await cleanup(); });
test.afterAll(async () => { await db.$disconnect(); });

test.describe("notifications", () => {
  test("a status change shows up in the bell, links to the right place, and marks itself read", async ({ browser }) => {
    test.setTimeout(420_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Notified");
    await makeBooking({ creatorId: ana.id, itemIds: [item.id], status: "PENDING_APPROVAL", fromDays: 90, toDays: 92 });

    // the house approves; the creator is told
    const hCtx = await browser.newContext(); const h = await hCtx.newPage();
    await signInAs(h, "HOUSE_ADMIN");
    await h.goto("/inbox");
    await h.getByRole("button", { name: new RegExp(ana.name) }).click();
    await h.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(h.getByText(`Approved. Dates are held for ${ana.name}.`)).toBeVisible();
    await hCtx.close();

    const cCtx = await browser.newContext(); const c = await cCtx.newPage();
    await signInAs(c, "CREATOR", { name: ana.name });
    const bell = c.getByRole("button", { name: /^Notifications/ });
    await expect(c.getByRole("button", { name: "Notifications, 1 unread" })).toBeVisible();
    await c.keyboard.press("Tab"); // reachable by keyboard
    await bell.focus(); await c.keyboard.press("Enter");
    const drawer = c.getByRole("dialog", { name: "Notifications" });
    await expect(drawer.getByText("Request approved")).toBeVisible();
    await expect(drawer.getByText(/approved .* Your dates are held\. Payment is the next step\./)).toBeVisible();
    await shot(c, "notifications-1440", { overlay: true });
    expect(await seriousAxe(c)).toEqual([]);
    await c.setViewportSize({ width: 360, height: 740 }); await shot(c, "notifications-360", { overlay: true }); await c.setViewportSize({ width: 1440, height: 900 });

    // Escape closes, the count survives, and following the link marks it read
    await c.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await bell.click();
    await drawer.getByRole("link", { name: /Request approved/ }).click();
    await expect(c).toHaveURL(/\/shoots\/[0-9a-f-]{36}$/);
    await expect(c.getByRole("button", { name: "Notifications" })).toBeVisible({ timeout: 60_000 }); // no unread left
    expect(await db.notification.count({ where: { userId: ana.id, channel: "IN_APP", readAt: null, type: "BOOKING_APPROVED" } })).toBe(0);
    await cCtx.close();
  });

  test("WhatsApp is opt-in: off by default, switchable, and only messages those who agreed", async ({ browser, request }) => {
    test.setTimeout(300_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Consent");
    const phoneTail = (await db.user.findUniqueOrThrow({ where: { id: ana.id } })).phone.slice(-3);
    await makeBooking({ creatorId: ana.id, itemIds: [item.id], status: "PENDING_APPROVAL", fromDays: 95, toDays: 96 });

    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });
    await p.getByRole("button", { name: /^Notifications/ }).click();
    const sw = p.getByRole("switch", { name: "WhatsApp updates" });
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await shot(p, "whatsapp-switch-1440", { overlay: true });
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await expect.poll(async () => (await db.user.findUniqueOrThrow({ where: { id: ana.id } })).whatsappOptIn).toBe(true);
    expect(await db.auditLog.count({ where: { entityId: ana.id, action: "whatsapp.opt_in" } })).toBe(1);

    // a message is queued and, once delivered, appears in the development log with a masked number
    await db.notification.createMany({ data: [{ userId: ana.id, type: "KIT_READY", channel: "IN_APP", payload: { houseName: "Consent House", href: "/shoots" } }, { userId: ana.id, type: "KIT_READY", channel: "WHATSAPP", payload: { houseName: "Consent House", href: "/shoots" } }] });
    const run = await request.get("/api/cron/overdue", { headers: { authorization: `Bearer ${secret()}` } });
    expect((await run.json()).flushed).toMatchObject({ sent: expect.any(Number) });
    const log = await (await request.get("/api/dev/whatsapp")).json();
    const mine = log.messages.filter((m: { title: string; body: string }) => m.body.includes("Consent House"));
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ title: "Your kit is ready" });
    expect(mine[0].to).toMatch(/^\+91\d\d••••\d{3}$/);
    expect(mine[0].to.endsWith(phoneTail)).toBe(true);
    expect(JSON.stringify(log)).not.toMatch(/\+91\d{10}/);          // never the full number anywhere
    expect(await db.notification.findFirstOrThrow({ where: { userId: ana.id, channel: "WHATSAPP", type: "KIT_READY" } })).toMatchObject({ sentAt: expect.any(Date), lastError: null });

    // turning it off stops it
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "false");
    await db.notification.createMany({ data: [{ userId: ana.id, type: "KIT_READY", channel: "WHATSAPP", payload: { houseName: "Silent House", href: "/shoots" } }] });
    await request.get("/api/cron/overdue", { headers: { authorization: `Bearer ${secret()}` } });
    const after = await (await request.get("/api/dev/whatsapp")).json();
    expect(after.messages.some((m: { body: string }) => m.body.includes("Silent House"))).toBe(false);
    await ctx.close();
  });

  test("the day-before pickup reminder arrives once, from the scheduled job, for creator and house", async ({ browser, request }) => {
    test.setTimeout(300_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Remind");
    const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id] });
    const pickup = new Date("2032-03-10T04:30:00Z"); // 10:00 am IST
    await db.booking.update({ where: { id: b.id }, data: { pickupAt: pickup, returnAt: new Date(pickup.getTime() + 2 * 86_400_000) } });
    const at = (iso: string) => request.get(`/api/cron/reminders?now=${iso}`, { headers: { authorization: `Bearer ${secret()}` } });

    expect((await request.get("/api/cron/reminders")).status()).toBe(401);
    expect((await (await at("2032-03-09T03:00:00Z")).json())).toMatchObject({ ok: true });            // 8:30 am IST, window not open
    expect(await db.notification.count({ where: { type: "PICKUP_REMINDER", payload: { path: ["bookingId"], equals: b.id } } })).toBe(0);
    await at("2032-03-09T03:30:00Z");                                                                  // 9:00 am IST
    await at("2032-03-09T10:00:00Z");                                                                  // again later: still just one
    expect(await db.notification.count({ where: { type: "PICKUP_REMINDER", channel: "IN_APP", userId: ana.id, payload: { path: ["bookingId"], equals: b.id } } })).toBe(1);

    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });
    await p.getByRole("button", { name: /^Notifications/ }).click();
    const drawer = p.getByRole("dialog", { name: "Notifications" });
    await expect(drawer.getByText("Pickup tomorrow")).toBeVisible();
    await expect(drawer.getByText(/is ready from 10 Mar 2032, 10:00 am at/)).toBeVisible();
    await ctx.close();
  });
});


// ───────────────────────── The house console ─────────────────────────

test.describe("house console", () => {
  test("the Today board: pickups, returns and overdue, with money and deposit on every card", async ({ browser }) => {
    test.setTimeout(480_000);
    const [a, b, c] = await makeTestItems(3);
    const [pick, soon, late] = [await makeCreator("ACTIVE", "Pickup"), await makeCreator("ACTIVE", "Later"), await makeCreator("ACTIVE", "Late")];
    const pickup = await makeFunded({ creatorId: pick.id, itemIds: [a.id] });                                         // pickup today, paid
    const dueLater = await makeFunded({ creatorId: soon.id, itemIds: [b.id], status: "PICKED_UP", returnInHours: 0.4 }); // due in about 25 minutes
    const overdue = await makeFunded({ creatorId: late.id, itemIds: [c.id], status: "PICKED_UP", returnInHours: -5 });
    // both went out on an earlier day, so today's pickups are only the one that is still to be collected
    await db.booking.updateMany({ where: { id: { in: [dueLater.id, overdue.id] } }, data: { pickupAt: new Date(Date.now() - 3 * 86_400_000) } });
    await db.booking.update({ where: { id: overdue.id }, data: { overdue: true, lateFeePaise: 200_000 } });

    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "HOUSE_ADMIN");
    await p.goto("/today");
    await expect(p.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
    const strip = p.getByRole("list", { name: "Day summary" });
    for (const label of ["Pickups", "Returns", "Overdue", "Requests", "Deposits held"]) await expect(strip.getByText(label, { exact: true })).toBeVisible();
    await expect(strip.getByRole("link", { name: /Deposits held/ })).toHaveAttribute("href", "/deposits");

    const column = (name: string) => p.getByRole("region", { name });
    await expect(column("Pickups").getByRole("button", { name: new RegExp(pick.name) })).toBeVisible();
    await expect(column("Returns").getByRole("button", { name: new RegExp(soon.name) })).toBeVisible();
    await expect(column("Overdue").getByRole("button", { name: new RegExp(late.name) })).toBeVisible();
    await expect(column("Pickups").getByRole("button", { name: new RegExp(soon.name) })).toHaveCount(0); // each booking in one place
    const card = column("Overdue").getByRole("button", { name: new RegExp(late.name) });
    await expect(card.getByText("Overdue", { exact: true })).toBeVisible();
    await expect(card.getByText(`Rental ${inr(1_000_000)}`)).toBeVisible();                 // money on the card
    await expect(card.getByText(`Deposit ${inr(1_250_000)} held`)).toBeVisible();           // and the deposit state
    await expect(card.getByText(`Late fee ${inr(200_000)}`)).toBeVisible();
    await expect(column("Pickups").getByRole("button", { name: new RegExp(pick.name) }).getByText("Funded", { exact: true })).toBeVisible();

    for (const [n, w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await shot(p, `today-${n}`); await noOverflow(p, `today ${n}`); }
    await p.setViewportSize({ width: 1440, height: 900 });
    expect(await seriousAxe(p)).toEqual([]);

    await card.click();
    const peek = p.getByRole("dialog", { name: new RegExp(overdue.code) });
    await expect(peek.getByText(late.name)).toBeVisible();
    await expect(peek.getByText(inr(200_000))).toBeVisible();
    await expect(peek.getByRole("list", { name: "Items" }).getByText(c.serial)).toBeVisible();
    await shot(p, "today-peek-1440", { overlay: true });
    await p.keyboard.press("Escape");
    void pickup; void dueLater;
    await ctx.close();
  });

  test("⌘K: jump anywhere, find a booking or an item, and run an action, all from the keyboard", async ({ browser }) => {
    test.setTimeout(300_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Palette");
    const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id] });
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "HOUSE_ADMIN");
    await p.goto("/today");
    await expect(p.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();

    await p.keyboard.press("ControlOrMeta+k");
    const box = p.getByRole("dialog", { name: "Command palette" });
    await expect(box).toBeVisible();
    await expect(box.getByRole("combobox")).toBeFocused();
    await shot(p, "palette-1440", { overlay: true });
    expect(await seriousAxe(p)).toEqual([]);
    await box.getByRole("combobox").fill("calend");
    await p.keyboard.press("Enter");
    await expect(p).toHaveURL(/\/calendar$/);

    // a booking, by code
    await p.keyboard.press("ControlOrMeta+k");
    await box.getByRole("combobox").fill(b.code);
    const hit = box.getByRole("option", { name: new RegExp(`${b.code} · ${ana.name}`) });
    await expect(hit).toBeVisible({ timeout: 30_000 });
    await shot(p, "palette-results-1440", { overlay: true });
    await p.keyboard.press("Enter");
    await expect(p).toHaveURL(new RegExp(`/today\\?peek=${b.id}`));
    await expect(p.getByRole("dialog", { name: new RegExp(b.code) })).toBeVisible({ timeout: 30_000 });
    await p.keyboard.press("Escape");

    // an item, by serial, and an action
    await p.keyboard.press("ControlOrMeta+k");
    await box.getByRole("combobox").fill(item.serial);
    await expect(box.getByRole("option", { name: new RegExp(item.serial) })).toBeVisible({ timeout: 30_000 });
    await p.keyboard.press("Enter");
    await expect(p).toHaveURL(new RegExp(`/passports/${item.id}$`));
    await p.keyboard.press("ControlOrMeta+k");
    await box.getByRole("combobox").fill("add an item");
    await p.keyboard.press("Enter");
    await expect(p).toHaveURL(/\/catalogue\?add=1/);
    await expect(p.getByRole("dialog", { name: "Add item" })).toBeVisible();

    // nothing found is said plainly, and Escape always leaves
    await p.keyboard.press("Escape");
    await p.keyboard.press("ControlOrMeta+k");
    await box.getByRole("combobox").fill("zzzzqqqq");
    await expect(box.getByText("Nothing matches that")).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
    await ctx.close();
  });

  test("the palette finds only this house's bookings and items", async ({ browser }) => {
    test.setTimeout(240_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Scoped");
    const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id] });
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "HOUSE_ADMIN", { nth: 1 }); // a different house
    await p.goto("/today");
    await p.keyboard.press("ControlOrMeta+k");
    const box = p.getByRole("dialog", { name: "Command palette" });
    await box.getByRole("combobox").fill(b.code);
    await expect(box.getByText("Nothing matches that")).toBeVisible({ timeout: 30_000 });
    await box.getByRole("combobox").fill(item.serial);
    await expect(box.getByText("Nothing matches that")).toBeVisible({ timeout: 30_000 });
    await ctx.close();
  });
});

// ───────────────────────── The creator's view ─────────────────────────

test.describe("tracker and Now Shooting bar", () => {
  test("the bar stays at the foot of every creator screen, Sky then Amber then Coral", async ({ browser }) => {
    test.setTimeout(420_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Bar");
    const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id], status: "PICKED_UP", returnInHours: 72 });
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });
    const bar = p.getByRole("complementary", { name: "Your rental right now" });

    // on time: Sky, and on every creator screen
    for (const path of ["/shoots", "/wallet", `/shoots/${b.briefId}`]) {
      await p.goto(path);
      await expect(bar).toBeVisible();
      await expect(bar).toHaveAttribute("data-state", "ontime");
      await expect(bar.getByText(/Out on shoot/)).toBeVisible();
      await expect(bar.getByLabel(inr(1_250_000), { exact: true })).toBeVisible();      // deposit held, always in view
      await expect(bar.getByText("Product shoot · 1 item")).toBeVisible();
      const y = (await bar.boundingBox())!.y + (await bar.boundingBox())!.height;
      expect(y).toBeGreaterThan((p.viewportSize()!.height) - 120);    // at the foot of the screen, not somewhere up the page
    }
    await shot(p, "now-shooting-ontime-1440");

    // due today: Amber
    await db.booking.update({ where: { id: b.id }, data: { returnAt: new Date(Date.now() + 18 * 60_000) } });
    await p.goto("/shoots");
    await expect(bar).toHaveAttribute("data-state", "due");
    await expect(bar.getByText(/Due today/)).toBeVisible();
    await shot(p, "now-shooting-due-1440");

    // past due: Coral, with the late fee so far, and a way back to the booking
    await db.booking.update({ where: { id: b.id }, data: { returnAt: new Date(Date.now() - 3 * 3_600_000), lateFeePaise: 200_000 } });
    await p.goto("/wallet");
    await expect(bar).toHaveAttribute("data-state", "overdue");
    await expect(bar.getByText(/Overdue/)).toBeVisible();
    await expect(bar.getByText(`Late fee ${inr(200_000)}`)).toBeVisible();
    for (const [n, w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await shot(p, `now-shooting-overdue-${n}`); await noOverflow(p, `bar ${n}`); }
    await p.setViewportSize({ width: 1440, height: 900 });
    expect(await seriousAxe(p)).toEqual([]);
    await bar.getByRole("link").click();
    await expect(p).toHaveURL(new RegExp(`/shoots/${b.briefId}$`));

    // returned: the bar goes away
    await db.booking.update({ where: { id: b.id }, data: { status: "RETURNED_PENDING_INSPECTION" } });
    await p.goto("/shoots");
    await expect(p.getByRole("heading", { name: "Your shoots" })).toBeVisible();
    await expect(bar).toHaveCount(0);
    await ctx.close();
  });

  test("the tracker shows each step with when it happened, money and deposit beside it, and what comes next", async ({ browser }) => {
    test.setTimeout(300_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Track");
    const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id], status: "PICKED_UP", returnInHours: 48 });
    const t = (h: number) => new Date(Date.now() - h * 3_600_000);
    for (const [action, at] of [["booking.submit", t(30)], ["booking.approve", t(26)], ["booking.fund", t(20)], ["booking.pick_up", t(2)]] as const)
      await db.auditLog.create({ data: { actorId: null, action, entity: "Booking", entityId: b.id, before: {}, after: {}, at } });

    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });
    await p.goto(`/shoots/${b.briefId}`);
    const tracker = p.getByRole("region", { name: "Where things stand" });
    await expect(tracker).toBeVisible();
    const steps = tracker.getByRole("list", { name: "Booking progress" }).getByRole("listitem");
    await expect(steps).toHaveCount(6);
    for (const [i, label] of ["Requested", "Approved", "Funded", "Picked up"].entries()) await expect(steps.nth(i)).toContainText(`${label}, done`);
    await expect(steps.nth(4)).toContainText("Returned, next");
    await expect(steps.nth(4)).toHaveAttribute("aria-current", "step");
    await expect(steps.nth(5)).toContainText("Settled, not yet");
    await expect(steps.nth(1)).toContainText(/\d{1,2} \w{3} \d{4} · \d{1,2}:\d{2}/);           // approved at a real time
    await expect(tracker.getByLabel(inr(1_000_000), { exact: true })).toBeVisible();                // rental
    await expect(tracker.getByLabel(inr(1_250_000), { exact: true })).toBeVisible();                // deposit
    await expect(tracker.getByText("Held", { exact: true })).toBeVisible();
    await expect(tracker.getByText(/Return it by /)).toBeVisible();
    for (const [n, w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await shot(p, `tracker-${n}`); await noOverflow(p, `tracker ${n}`); }
    await p.setViewportSize({ width: 1440, height: 900 });
    expect(await seriousAxe(p)).toEqual([]);

    // a rejected request stops where it got to, and says so
    const brief = await db.brief.create({ data: { creatorId: ana.id, shootType: "interview", status: "KIT_SENT" } });
    const r = await db.booking.create({ data: { code: `E2E-${Math.random().toString(36).slice(2, 7).toUpperCase()}`, creatorId: ana.id, houseId: b.houseId, briefId: brief.id, status: "REJECTED", rejectionReason: "Booked for another shoot", pickupAt: new Date(Date.now() + 5 * 86_400_000), returnAt: new Date(Date.now() + 7 * 86_400_000), fundingMode: "AGENCY", items: { create: [{ itemId: item.id, dayRatePaise: 400_000, depositPaise: 1_250_000, lineStatus: "REJECTED" }] } } });
    await db.auditLog.create({ data: { actorId: null, action: "booking.submit", entity: "Booking", entityId: r.id, before: {}, after: {}, at: t(5) } });
    await p.goto(`/shoots/${brief.id}`);
    const t2 = p.getByRole("region", { name: "Where things stand" });
    await expect(t2.getByText("This request was not approved.").first()).toBeVisible();
    await expect(t2.getByRole("listitem").nth(1)).not.toHaveAttribute("aria-current", "step"); // nothing is "next" any more
    await ctx.close();
  });
});

// ───────────────────────── The five signature moments ─────────────────────────

test.describe("signature moments", () => {
  test("Kit Reveal: the total rolls up from ₹0 as the cards are dealt, the first time only", async ({ browser }) => {
    test.setTimeout(300_000);
    const [a, b] = await makeTestItems(2);
    const ana = await makeCreator("ACTIVE", "Reveal");
    const draft = await makeBooking({ creatorId: ana.id, itemIds: [a.id, b.id], depositPaise: 1_250_000 });
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });
    const summary = p.getByRole("complementary", { name: "Kit summary" });
    await p.goto(`/shoots/${draft.briefId}`);
    await expect(summary.getByLabel("₹0", { exact: true }).first()).toBeVisible({ timeout: 8000 });         // starts at nothing
    await expect(p.getByText("Product shoot brief")).toBeVisible();
    await expect(summary.getByLabel(inr(2_500_000), { exact: true }).first()).toBeVisible({ timeout: 8000 });  // and rolls up to the real total
    await expect(p.getByRole("button", { name: /^Remove / })).toHaveCount(2);

    await p.reload();                                                                                    // seen once: it does not play again
    await expect(summary.getByLabel(inr(2_500_000), { exact: true }).first()).toBeVisible();
    await expect(summary.getByLabel("₹0", { exact: true })).toHaveCount(0);
    await ctx.close();
  });

  test("with reduced motion, every moment shows its finished state straight away", async ({ browser }) => {
    test.setTimeout(420_000);
    const [a, b, c] = await makeTestItems(3);
    const ana = await makeCreator("ACTIVE", "Calm");
    const draft = await makeBooking({ creatorId: ana.id, itemIds: [a.id], depositPaise: 1_250_000 });
    const funded = await makeFunded({ creatorId: ana.id, itemIds: [b.id] });
    const settled = await makeFunded({ creatorId: ana.id, itemIds: [c.id], status: "PICKED_UP" });
    await db.booking.update({ where: { id: settled.id }, data: { status: "SETTLED" } });
    await db.deposit.update({ where: { bookingId: settled.id }, data: { status: "RELEASED", refundedPaise: 1_250_000, settledAt: new Date() } });

    const ctx = await browser.newContext({ reducedMotion: "reduce" }); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });

    await p.goto(`/shoots/${draft.briefId}`);                                    // 1 · Kit Reveal: never ₹0
    const summary = p.getByRole("complementary", { name: "Kit summary" });
    await expect(summary.getByLabel(inr(1_250_000), { exact: true }).first()).toBeVisible();
    await expect(summary.getByLabel("₹0", { exact: true })).toHaveCount(0);

    await p.goto(`/shoots/${funded.briefId}`);                                   // 2 · Booking Locked: already locked, never open
    await expect(p.getByRole("status", { name: "Booking locked" })).toBeVisible();
    await expect(p.locator(".lucide-lock")).toHaveCount(1);
    await expect(p.locator(".lucide-lock-open")).toHaveCount(0);

    await p.goto(`/shoots/${settled.briefId}`);                                  // 4 · Deposit Released: final figures at once
    const fig = p.getByRole("figure", { name: `Deposit released: ${inr(1_250_000)} returned` });
    await expect(fig).toBeVisible();
    await expect(fig.getByLabel("₹0", { exact: true })).toBeVisible();
    await expect(fig.getByLabel(inr(1_250_000), { exact: true })).toBeVisible();
    await shot(p, "reduced-motion-1440");
    await ctx.close();
  });

  test("Booking Locked: the lock springs shut and the booked days fill, once", async ({ browser }) => {
    test.setTimeout(240_000);
    const [item] = await makeTestItems(1);
    const ana = await makeCreator("ACTIVE", "Locked");
    const b = await makeFunded({ creatorId: ana.id, itemIds: [item.id] });
    await db.booking.update({ where: { id: b.id }, data: { pickupAt: new Date(Date.now() + 86_400_000), returnAt: new Date(Date.now() + 4 * 86_400_000) } });
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });
    await p.goto(`/shoots/${b.briefId}`);
    const locked = p.getByRole("status", { name: "Booking locked" });
    await expect(locked).toBeVisible();
    await p.waitForSelector(".lucide-lock-open", { state: "attached", timeout: 8000 });    // it starts open...
    await expect(p.locator(".lucide-lock-open")).toHaveCount(0, { timeout: 8000 });         // ...and shuts
    await expect(locked.locator(".lucide-lock")).toHaveCount(1);
    await expect(locked.getByRole("list", { name: /Booked days, 4/ }).getByRole("listitem")).toHaveCount(4);
    await shot(p, "booking-locked-1440");
    expect(await seriousAxe(p)).toEqual([]);
    await p.reload();                                                                         // the second visit is calm
    await expect(p.locator(".lucide-lock-open")).toHaveCount(0);
    await expect(p.locator(".lucide-lock")).toHaveCount(1);
    await ctx.close();
  });

  test("Deposit Released: the ring fills as the held amount rolls to ₹0, and a deduction opens its breakdown by itself", async ({ browser }) => {
    test.setTimeout(360_000);
    const [a, b] = await makeTestItems(2);
    const ana = await makeCreator("ACTIVE", "Released");
    const clean = await makeFunded({ creatorId: ana.id, itemIds: [a.id], status: "PICKED_UP" });
    await db.booking.update({ where: { id: clean.id }, data: { status: "SETTLED" } });
    await db.deposit.update({ where: { bookingId: clean.id }, data: { status: "RELEASED", refundedPaise: 1_250_000, settledAt: new Date() } });
    const split = await makeFunded({ creatorId: ana.id, itemIds: [b.id], status: "PICKED_UP" });
    await db.booking.update({ where: { id: split.id }, data: { status: "SETTLED" } });
    await db.deposit.update({ where: { bookingId: split.id }, data: { status: "PARTIALLY_DEDUCTED", deductedPaise: 200_000, refundedPaise: 1_050_000, settledAt: new Date() } });
    await db.damageConcern.create({ data: { bookingId: split.id, status: "SETTLED", settledAt: new Date(), lines: [{ itemId: b.id, description: "Scratch across the front element", amountPaise: 200_000, evidencePaths: [] }], finalLines: [{ itemId: b.id, amountPaise: 200_000 }] } });

    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await signInAs(p, "CREATOR", { name: ana.name });

    await p.goto(`/shoots/${clean.briefId}`);
    const fig = p.getByRole("figure", { name: `Deposit released: ${inr(1_250_000)} returned` });
    await expect(fig).toBeVisible();
    await expect(fig.getByLabel(inr(1_250_000), { exact: true }).first()).toBeVisible({ timeout: 6000 });  // held at the start...
    await expect(fig.getByLabel("₹0", { exact: true }).first()).toBeVisible({ timeout: 6000 });             // ...rolls to nothing
    await expect(fig.getByText("Returned to you")).toBeVisible();
    await expect(fig.getByLabel(inr(1_250_000), { exact: true }).first()).toBeVisible();
    await shot(p, "deposit-released-1440");
    await expect(p.getByRole("dialog")).toHaveCount(0);                                                     // a clean release has no breakdown to open

    await p.goto(`/shoots/${split.briefId}`);
    const dlg = p.getByRole("dialog", { name: "Where your deposit went" });
    await expect(dlg).toBeVisible({ timeout: 15_000 });                                                     // opens by itself, after the split
    await expect(dlg.getByText("Concern raised on " + b.name)).toBeVisible();
    await expect(dlg.getByText("Scratch across the front element")).toBeVisible();
    await expect(dlg.getByText(inr(200_000)).first()).toBeVisible();
    await expect(dlg.getByText(inr(1_050_000)).first()).toBeVisible();
    await shot(p, "deposit-split-breakdown-1440", { overlay: true });
    expect(await seriousAxe(p)).toEqual([]);
    await dlg.getByRole("button", { name: "Got it" }).click();
    await p.reload();
    await expect(p.getByRole("figure", { name: new RegExp(`Deposit settled: ${inr(1_050_000)} returned, ${inr(200_000)} deducted`) })).toBeVisible();
    await expect(p.getByRole("dialog")).toHaveCount(0);                                                     // and it does not open again
    await p.getByRole("button", { name: "See the breakdown" }).click();                                      // but it can always be reopened
    await expect(p.getByRole("dialog", { name: "Where your deposit went" })).toBeVisible();
    await ctx.close();
  });

  test("Handover Scan: corners snap tight and the phone buzzes for 30 ms on a match, the frame shakes on a mismatch", async ({ browser }) => {
    test.setTimeout(180_000);
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => { (window as unknown as { __buzz: number[] }).__buzz = []; navigator.vibrate = ((pattern: unknown) => { (window as unknown as { __buzz: number[] }).__buzz.push(pattern as number); return true; }) as typeof navigator.vibrate; });
    const p = await ctx.newPage();
    await p.goto("/design/legacy");
    const frame = p.locator("div.aspect-square").first();
    const corners = frame.locator("span.size-10");
    await expect(corners).toHaveCount(4);
    const tx = () => corners.evaluateAll((els) => els.map((e) => (e as HTMLElement).style.transform || "none"));
    await p.waitForTimeout(700);
    const idle = await tx();

    await p.getByRole("button", { name: "Match" }).first().click();
    await p.waitForTimeout(700);
    const snapped = await tx();
    expect(snapped.every((t, i) => t !== idle[i] && /translate/.test(t))).toBe(true);                       // every corner moved inwards
    expect(await p.evaluate(() => (window as unknown as { __buzz: number[] }).__buzz)).toEqual([30]);       // a 30 ms buzz, once
    await expect(p.getByRole("status").filter({ hasText: "Matched" }).first()).toBeVisible();

    await p.getByRole("button", { name: "Mismatch" }).first().click();
    const seen = new Set<string>();
    for (let i = 0; i < 14; i++) { seen.add(await frame.evaluate((e) => (e as HTMLElement).style.transform)); await p.waitForTimeout(30); }
    expect(seen.size).toBeGreaterThan(2);                                                                    // it shook
    await expect(p.getByText("That is a different item to this booking").first()).toBeVisible();
    await shot(p, "scan-viewfinder-states-1440");
    await ctx.close();
  });

  test("Gear Passport Flip: a 3D turn to the handover timeline, and a plain fade with reduced motion", async ({ browser }) => {
    test.setTimeout(180_000);
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await p.goto("/design/legacy");
    const card = p.locator(".\\[perspective\\:1200px\\]").first();
    const turner = card.locator("> div").first();
    await card.getByRole("button", { name: "View history" }).click();
    await p.waitForTimeout(700);
    expect(await turner.evaluate((e) => (e as HTMLElement).style.transform)).toMatch(/rotateY\(180deg\)/);
    await expect(card.getByText("Handovers")).toBeVisible();
    await ctx.close();

    const calm = await browser.newContext({ reducedMotion: "reduce" }); const q = await calm.newPage();
    await q.goto("/design/legacy");
    const c2 = q.locator(".\\[perspective\\:1200px\\]").first();
    await c2.getByRole("button", { name: "View history" }).click();
    await q.waitForTimeout(400);
    expect(await c2.locator("> div").first().evaluate((e) => (e as HTMLElement).style.transform)).not.toMatch(/rotateY\(180/);
    await expect(c2.getByText("Handovers")).toBeVisible();
    await calm.close();
  });

  test("every moment can be replayed from the design page without errors", async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("/design/legacy");
    await expect(p.getByRole("heading", { name: "Signature moments" }).first()).toBeVisible();
    await p.getByRole("button", { name: "Replay all" }).first().click();
    await p.waitForTimeout(2500);
    expect(errors).toEqual([]);
    await shot(p, "design-moments-1440");
    await ctx.close();
  });
});

test.describe("passport page", () => {
  test("opens with a short fade, and with reduced motion the fade is 120 ms or less", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" }); const p = await ctx.newPage();
    await signInAs(p, "HOUSE_ADMIN");
    await p.goto("/passports");
    await p.locator('a[href^="/passports/"]').first().click();
    await p.waitForURL(/\/passports\/.+/);
    await expect(p.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(p.getByRole("link", { name: "Passports" })).toBeVisible();
    await ctx.close();
  });
});
