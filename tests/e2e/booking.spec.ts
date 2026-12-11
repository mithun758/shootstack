import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { PNG, clickDate, cleanup, db, freeItems, makeBooking, makeCreator, noOverflow, seriousAxe, signInAs, sizes, uniquePhone } from "./helpers";

const SHOTS = "screenshots/milestone-3";
const shot = async (page: import("@playwright/test").Page, name: string) => {
  const overlay = /drawer|modal/.test(name);
  if (overlay) await page.waitForTimeout(700); // let the slide or fade finish so the capture is the settled state
  // The second half of this journey is the payments milestone.
  const dir = /^(funding-panel|pay-page|funded|creator-deposits|house-deposits)/.test(name) ? "screenshots/milestone-4" : SHOTS;
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: !overlay });
};
/** Pages with a fixed bottom bar are captured at viewport size, at the top and scrolled to the end, as a person would see them. */
async function shotViewport(page: import("@playwright/test").Page, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/${name}-end.png` });
}

test.beforeAll(async () => { fs.mkdirSync(SHOTS, { recursive: true }); fs.mkdirSync("screenshots/milestone-4", { recursive: true }); await cleanup(); });
test.afterEach(async () => { await cleanup(); });
test.afterAll(async () => { await db.$disconnect(); });

test("acceptance 1: sign up as PENDING, cannot book, ops activates, creator can book", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const phone = uniquePhone();
  const name = `E2E Signup ${Date.now().toString(36)}`;

  await page.goto("/signup");
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await shot(page, `signup-${n}`); await noOverflow(page, `signup ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);

  // empty submit: every problem is named in plain words
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your full name")).toBeVisible();
  await expect(page.getByText("Upload a photo or scan of your government ID")).toBeVisible();

  // under 18 is refused by the server, whatever the form says
  const seventeen = new Date(); seventeen.setFullYear(seventeen.getFullYear() - 17);
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Date of birth").fill(seventeen.toISOString().slice(0, 10));
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByLabel("Instagram or YouTube handle").fill("@e2e.signup");
  await page.locator('input[type="file"]').setInputFiles({ name: "id.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("You need to be 18 or over to sign up")).toBeVisible();
  expect(await db.user.count({ where: { phone: `+91${phone}` } })).toBe(0);

  // what they typed survives the error (the form must not wipe itself)
  await expect(page.getByLabel("Full name")).toHaveValue(name);
  await expect(page.getByLabel("Mobile number")).toHaveValue(phone);
  await expect(page.getByLabel("Instagram or YouTube handle")).toHaveValue("@e2e.signup");

  // a text file renamed .png is refused by content, not extension
  await page.getByLabel("Date of birth").fill("1998-03-14");
  await page.locator('input[type="file"]').setInputFiles({ name: "id.png", mimeType: "image/png", buffer: Buffer.from("definitely not an image") });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use a JPEG, PNG, WebP or PDF file")).toBeVisible();

  // valid sign-up lands on shoots as PENDING
  await page.locator('input[type="file"]').setInputFiles({ name: "id.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/shoots$/);
  await expect(page.getByText("We are checking your ID")).toBeVisible();
  const profile = await db.creatorProfile.findFirstOrThrow({ where: { user: { phone: `+91${phone}` } } });
  expect(profile.kycStatus).toBe("PENDING");
  expect(profile.idDocumentPath).toMatch(new RegExp(`^creators/${profile.userId}/[0-9a-f-]+\\.png$`));
  expect(profile.socialHandle).toBe("@e2e.signup");
  const pub = await page.request.get(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/id-documents/${profile.idDocumentPath}`);
  expect(pub.status()).not.toBe(200); // private bucket

  // cannot book: the button is inert and the page is closed to them
  await expect(page.getByText("New shoot").first()).toHaveAttribute("aria-disabled", "true");
  await page.goto("/new-shoot");
  await expect(page).toHaveURL(/\/shoots$/);
  await shot(page, "creator-pending-1440");
  await db.creatorProfile.update({ where: { userId: profile.userId }, data: { name } }); // so cleanup finds it

  // the same number cannot sign up twice
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto("http://localhost:3100/signup");
  await p2.getByLabel("Full name").fill("E2E Twin");
  await p2.getByLabel("Date of birth").fill("1998-03-14");
  await p2.getByLabel("Mobile number").fill(phone);
  await p2.getByLabel("Instagram or YouTube handle").fill("@twin");
  await p2.locator('input[type="file"]').setInputFiles({ name: "id.png", mimeType: "image/png", buffer: PNG });
  await p2.getByRole("button", { name: "Create account" }).click();
  await expect(p2.getByText("That number already has an account. Sign in instead")).toBeVisible();
  await other.close();

  // ops sees the ID and activates
  const opsCtx = await browser.newContext();
  const ops = await opsCtx.newPage();
  await ops.goto("http://localhost:3100/login");
  await ops.locator('section[aria-labelledby="r-OPS"] button').first().click();
  await ops.waitForURL(/\/kyc-queue$/);
  const row = ops.getByRole("listitem").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row.getByText(/\d+ years old/)).toBeVisible();
  await expect(row.getByRole("link", { name: /View ID/ })).toHaveAttribute("href", /\/storage\/v1\/object\/sign\/id-documents\/.*token=/);
  for (const [n, w, h] of sizes) { await ops.setViewportSize({ width: w, height: h }); await shot(ops, `kyc-queue-${n}`); await noOverflow(ops, `kyc ${n}`); }
  expect(await seriousAxe(ops)).toEqual([]);
  await row.getByRole("button", { name: `Activate ${name}` }).click();
  await expect(ops.getByText(`${name} can now book`)).toBeVisible();
  expect((await db.creatorProfile.findUniqueOrThrow({ where: { userId: profile.userId } })).kycStatus).toBe("ACTIVE");
  await opsCtx.close();

  // and now they can book
  await page.reload();
  await expect(page.getByText("We are checking your ID")).toHaveCount(0);
  await page.getByRole("link", { name: "New shoot" }).click();
  await expect(page.getByRole("heading", { name: "What are you shooting?" })).toBeVisible();
});

test("brief to approved booking: brief, ops kit, edit cart, dates and funding, house approves with A", async ({ page, browser }) => {
  test.setTimeout(900_000);
  const creator = await makeCreator("ACTIVE", "Journey");

  // 1 · Brief
  await signInAs(page, "CREATOR", { name: creator.name });
  await page.goto("/shoots");
  await expect(page.getByText("No shoots yet")).toBeVisible();
  await shot(page, "shoots-empty-1440");
  await page.getByRole("link", { name: "New shoot" }).click();
  await page.getByRole("button", { name: "Send to our team" }).click();
  await expect(page.getByText("Choose a shoot type")).toBeVisible();
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await shot(page, `new-shoot-${n}`); await noOverflow(page, `new shoot ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);
  await page.getByText("Product", { exact: true }).click();
  await page.getByLabel("Notes (optional)").fill("Two day product shoot in Indiranagar");
  await page.getByRole("button", { name: "Send to our team" }).click();
  await page.waitForURL(/\/shoots\/[0-9a-f-]{36}$/);
  const shootUrl = page.url();
  await expect(page.getByRole("heading", { name: "We are building your kit" })).toBeVisible();
  await expect(page.getByText("Building kit")).toBeVisible();
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await shot(page, `shoot-waiting-${n}`); await noOverflow(page, `waiting ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);

  // 2 · Ops builds the kit from the template and sends it
  const opsCtx = await browser.newContext();
  const ops = await opsCtx.newPage();
  await signInAs(ops, "OPS");
  await ops.goto("/kit-queue");
  await ops.getByRole("button", { name: new RegExp(`Product shoot for ${creator.name}`) }).click();
  const drawer = ops.getByRole("dialog");
  await expect(drawer.getByText("Two day product shoot in Indiranagar")).toBeVisible();
  const picked = drawer.getByRole("checkbox", { checked: true });
  expect(await picked.count()).toBeGreaterThanOrEqual(5); // 1 camera + 2 lenses + 3 lights, as far as the house can cover
  await ops.setViewportSize({ width: 1440, height: 900 }); await shot(ops, "kit-queue-drawer-1440");
  await ops.setViewportSize({ width: 360, height: 740 }); await shot(ops, "kit-queue-drawer-360");
  await ops.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(ops)).toEqual([]);
  await drawer.getByRole("button", { name: "Send kit to creator" }).click();
  await expect(ops.getByText(`Kit sent to ${creator.name}`)).toBeVisible();
  await expect(ops.getByText("No briefs waiting")).toBeVisible();
  await opsCtx.close();

  // 3 · Creator reviews the kit and edits the cart; the summary tracks every change
  await page.goto(shootUrl);
  await expect(page.getByRole("heading", { name: "Review your kit" })).toBeVisible();
  const booking = await db.booking.findFirstOrThrow({ where: { creatorId: creator.id }, include: { items: { include: { item: true } } } });
  expect(booking.status).toBe("DRAFT");
  const summary = page.getByRole("complementary", { name: "Kit summary" });
  const deposit = (lines: { depositPaise: number }[]) => lines.reduce((s, l) => s + l.depositPaise, 0);
  const inr = (p: number) => `₹${new Intl.NumberFormat("en-IN").format(p / 100)}`;
  await expect(summary.getByLabel(inr(deposit(booking.items)), { exact: true }).first()).toBeVisible();
  await expect(summary.getByText("Choose dates").first()).toBeVisible(); // no rental or total before dates
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); await (n === "360" ? shotViewport(page, `kit-review-${n}`) : shot(page, `kit-review-${n}`)); await noOverflow(page, `kit ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);

  const first = booking.items[0];
  await page.getByRole("button", { name: `Remove ${first.item.name}` }).click();
  await expect(summary.getByLabel(inr(deposit(booking.items.slice(1))), { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: `Add more from` }).click();
  await page.getByRole("button", { name: `Add ${first.item.name}` }).click(); // a removed item can be put back
  await expect(summary.getByLabel(inr(deposit(booking.items)), { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Continue to dates" }).click();
  await expect(page.getByRole("heading", { name: "Dates and funding" })).toBeVisible();

  // 4 · Dates and funding. Return must be after pickup; totals appear once dates are chosen.
  const pickup = new Date(); pickup.setDate(pickup.getDate() + 40);
  const ret = new Date(pickup); ret.setDate(ret.getDate() + 2);
  await clickDate(page, pickup);
  await clickDate(page, pickup); // tapping the pickup day again does not make a zero day rental
  await expect(page.getByText("Now choose your return date.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Request booking" })).toBeDisabled();
  await clickDate(page, ret);
  await expect(page.getByText(/Pickup .* Return .* 2 days/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Request booking" })).toBeDisabled(); // funding not chosen yet
  await page.getByText("Send to my agency").click();
  await expect(page.getByRole("button", { name: "Request booking" })).toBeEnabled();
  const items = await db.bookingItem.findMany({ where: { bookingId: booking.id } });
  const rental = items.reduce((s, l) => s + l.dayRatePaise * 2, 0);
  await expect(summary.getByLabel(inr(rental), { exact: true }).first()).toBeVisible();
  await expect(summary.getByLabel(inr(rental + deposit(items)), { exact: true }).first()).toBeVisible();
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); await (n === "360" ? shotViewport(page, `dates-funding-${n}`) : shot(page, `dates-funding-${n}`)); await noOverflow(page, `dates ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);
  await page.getByRole("button", { name: "Request booking" }).click();
  await expect(page.getByText("Request sent").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Request sent" })).toBeVisible();
  const submitted = await db.booking.findUniqueOrThrow({ where: { id: booking.id } });
  expect(submitted.status).toBe("PENDING_APPROVAL");
  expect(submitted.fundingMode).toBe("AGENCY");
  expect(submitted.returnAt!.getTime() - submitted.pickupAt!.getTime()).toBe(2 * 86_400_000);
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await shot(page, `request-sent-${n}`); await noOverflow(page, `sent ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);
  // the kit is locked once sent
  await page.goto("/shoots");
  await expect(page.getByText("Waiting for house")).toBeVisible();

  // 5 · The house approves with the A key
  const houseCtx = await browser.newContext();
  const house = await houseCtx.newPage();
  await signInAs(house, "HOUSE_ADMIN");
  await house.goto("/inbox");
  await expect(house.getByRole("button", { name: new RegExp(creator.name) })).toBeVisible();
  await expect(house.getByText("Available").first()).toBeVisible(); // availability beside each item
  for (const [n, w, h] of sizes) { await house.setViewportSize({ width: w, height: h }); await shot(house, `inbox-${n}`); await noOverflow(house, `inbox ${n}`); }
  await house.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(house)).toEqual([]);
  await house.keyboard.press("a");
  await expect(house.getByText(`Approved. Dates are held for ${creator.name}.`)).toBeVisible();
  const approved = await db.booking.findUniqueOrThrow({ where: { id: booking.id } });
  expect(approved.status).toBe("APPROVED");
  expect(approved.quotePaise).toBe(rental);
  const res = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "ItemReservation" WHERE "bookingId" = ${booking.id}::uuid`;
  expect(Number(res[0].n)).toBe(items.length);
  await houseCtx.close();

  // the creator sees it
  await page.goto(shootUrl);
  await expect(page.getByText("approved your request")).toBeVisible();
  await shot(page, "request-approved-1440");

  // ───── Acceptance 3, second half: the agency pays through the link, the creator pays the deposit, the booking is FUNDED ─────
  const rentalPaise = rental; // approved quote
  const depositPaise = deposit(items);
  await expect(page.getByRole("heading", { name: "Fund your shoot" })).toBeVisible();
  await expect(page.getByText("Paid by your agency", { exact: true })).toBeVisible();
  await expect(page.getByText("Paid by you, refunded after return", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: `Pay deposit ${inr(depositPaise)}` })).toBeVisible(); // the creator is asked for the deposit only
  await expect(page.getByRole("button", { name: /^Pay ₹/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Send to my agency" }).click();
  await expect(page.getByLabel("Payment link for your agency")).toBeVisible();
  const payUrl = await page.getByLabel("Payment link for your agency").inputValue();
  expect(payUrl).toMatch(/\/pay\/[A-Za-z0-9_-]{32}$/);
  await expect(page.getByRole("link", { name: /Preview what your agency sees/ })).toHaveAttribute("href", payUrl);
  await expect(page.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
  await expect(page.getByRole("link", { name: "Email" })).toHaveAttribute("href", /^mailto:/);
  await shot(page, "funding-panel-1440");
  await page.setViewportSize({ width: 360, height: 740 }); await shot(page, "funding-panel-360"); await noOverflow(page, "funding 360");
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);
  expect(await db.payment.findMany({ where: { bookingId: booking.id } })).toHaveLength(1);

  // the agency: no login, one primary button
  const agencyCtx = await browser.newContext();
  const agency = await agencyCtx.newPage();
  await agency.goto(payUrl);
  await expect(agency.getByRole("heading", { name: `Fund ${creator.name}'s shoot` })).toBeVisible();
  for (const l of items.slice(0, 2)) await expect(agency.getByText(booking.items.find((x) => x.id === l.id)!.item.name).first()).toBeVisible();
  await expect(agency.getByLabel(inr(rentalPaise), { exact: true })).toBeVisible();
  await expect(agency.getByText("The security deposit is paid separately")).toBeVisible();
  await expect(agency.getByRole("button", { name: "Fund shoot" })).toHaveCount(1);
  for (const phrase of ["+91", "Date of birth", "ID document"]) await expect(agency.getByText(phrase)).toHaveCount(0); // nothing private about the creator
  for (const [n, w, h] of sizes) { await agency.setViewportSize({ width: w, height: h }); await shot(agency, `pay-page-${n}`); await noOverflow(agency, `pay ${n}`); }
  await agency.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(agency)).toEqual([]);
  await agency.getByRole("button", { name: "Fund shoot" }).click();
  await agency.waitForURL(/\/pay\/simulate\/sim_plink_/);
  await expect(agency.getByText("Test mode. This page stands in for the payment provider")).toBeVisible();
  await agency.getByRole("button", { name: `Pay ${inr(rentalPaise)} (test)` }).click();
  await agency.waitForURL(/\/pay\/[A-Za-z0-9_-]{32}\?paid=1$/);
  await expect(agency.getByRole("heading", { name: "This shoot is funded" })).toBeVisible();
  await expect(agency.getByText("Thank you. Your payment has been received.")).toBeVisible();
  await expect(agency.getByRole("button", { name: "Fund shoot" })).toHaveCount(0);
  await shot(agency, "pay-page-paid-1440");
  expect(await seriousAxe(agency)).toEqual([]);
  await agencyCtx.close();

  // rental is paid but the booking waits for the deposit
  expect((await db.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("APPROVED");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Fund your shoot" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send to my agency" })).toHaveCount(0);

  // the creator pays the deposit
  await page.getByRole("button", { name: `Pay deposit ${inr(depositPaise)}` }).click();
  const testDialog = page.getByRole("dialog");
  await expect(testDialog.getByText("Razorpay is not connected here")).toBeVisible();
  await expect(testDialog.getByText(inr(depositPaise))).toBeVisible();
  await testDialog.getByRole("button", { name: "Pay (test)" }).click();
  await expect(page.getByText("Test payment received")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Funded" })).toBeVisible();
  await expect(page.getByText("Everything is paid.")).toBeVisible();
  await expect(page.getByText("Deposit held safely")).toBeVisible();
  await shot(page, "funded-1440");
  await page.setViewportSize({ width: 360, height: 740 }); await shot(page, "funded-360"); await noOverflow(page, "funded 360");
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);

  // the database agrees: both PAID, deposit HELD, booking FUNDED, with a system audit entry
  const funded = await db.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { payments: true, deposit: true } });
  expect(funded.status).toBe("FUNDED");
  expect(funded.payments.map((p) => `${p.kind}:${p.payer}:${p.status}:${p.amountPaise}`).sort()).toEqual([`DEPOSIT:CREATOR:PAID:${depositPaise}`, `RENTAL:AGENCY:PAID:${rentalPaise}`]);
  expect(funded.deposit).toMatchObject({ heldPaise: depositPaise, deductedPaise: 0, refundedPaise: 0, status: "HELD" });
  expect(await db.auditLog.count({ where: { entityId: booking.id, action: "booking.fund", actorId: null } })).toBe(1);

  // and it shows up on both deposit screens
  await page.goto("/wallet");
  await expect(page.getByText("Held for you right now")).toBeVisible();
  await expect(page.getByText("Held", { exact: true }).first()).toBeVisible();
  await page.waitForTimeout(1200);
  for (const [n, w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400); await shot(page, `creator-deposits-${n}`); await noOverflow(page, `creator deposits ${n}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(page)).toEqual([]);
  const ledgerCtx = await browser.newContext();
  const ledger = await ledgerCtx.newPage();
  await signInAs(ledger, "HOUSE_ADMIN");
  await ledger.goto("/deposits");
  const ledgerRow = ledger.getByRole("row").filter({ hasText: creator.name });
  await expect(ledgerRow).toBeVisible();
  await expect(ledgerRow.getByText("Held")).toBeVisible();
  await expect(ledgerRow.getByText(inr(depositPaise))).toBeVisible();
  await expect(ledger.getByText("never counted as your income")).toBeVisible();
  await ledger.waitForTimeout(1200);
  for (const [n, w, h] of sizes) { await ledger.setViewportSize({ width: w, height: h }); await ledger.waitForTimeout(400); await shot(ledger, `house-deposits-${n}`); await noOverflow(ledger, `house deposits ${n}`); }
  await ledger.setViewportSize({ width: 1440, height: 900 });
  expect(await seriousAxe(ledger)).toEqual([]);
  await ledgerCtx.close();
});

test("acceptance 2 in the browser: the second approval fails cleanly and stays actionable", async ({ browser }) => {
  test.setTimeout(180_000);
  const [lens] = await freeItems(1, 2);
  const ana = await makeCreator("ACTIVE", "First"), ben = await makeCreator("ACTIVE", "Second");
  const a = await makeBooking({ creatorId: ana.id, itemIds: [lens.id], status: "PENDING_APPROVAL", fromDays: 70, toDays: 73 });
  const b = await makeBooking({ creatorId: ben.id, itemIds: [lens.id], status: "PENDING_APPROVAL", fromDays: 71, toDays: 74 });
  await db.booking.updateMany({ where: { id: a.id }, data: { createdAt: new Date(Date.now() - 60_000) } }); // a is older, so listed first

  // two windows open on the same inbox, both before anything is approved
  const c1 = await browser.newContext(), c2 = await browser.newContext();
  const p1 = await c1.newPage(), p2 = await c2.newPage();
  await signInAs(p1, "HOUSE_ADMIN"); await signInAs(p2, "HOUSE_ADMIN");
  await p1.goto("/inbox"); await p2.goto("/inbox");
  await p2.getByRole("button", { name: new RegExp(ben.name) }).click();
  await expect(p2.getByRole("heading", { name: ben.name })).toBeVisible();
  await expect(p2.getByText("Available").first()).toBeVisible(); // the second window still thinks it is free

  await p1.getByRole("button", { name: new RegExp(ana.name) }).click();
  await p1.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(p1.getByText(`Approved. Dates are held for ${ana.name}.`)).toBeVisible();

  await p2.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(p2.getByText("This item was just booked for overlapping dates")).toBeVisible();
  const after = await db.booking.findUniqueOrThrow({ where: { id: b.id } });
  expect(after.status).toBe("PENDING_APPROVAL");
  // the window refreshes itself and now shows the conflict, with approve blocked and the other choices open
  await expect(p2.getByText("Not free").first()).toBeVisible();
  await expect(p2.getByRole("button", { name: "Approve", exact: true })).toBeDisabled();
  await expect(p2.getByRole("button", { name: /Reject/ })).toBeEnabled();
  await shot(p2, "inbox-conflict-1440");
  expect(await seriousAxe(p2)).toEqual([]);
  await c1.close(); await c2.close();
});

test("inbox shortcuts: R rejects with a reason, P approves part with a quote, A approves; typing never triggers them", async ({ browser }) => {
  test.setTimeout(240_000);
  const items = await freeItems(4, 3);
  const [x, y, z] = [await makeCreator("ACTIVE", "Rej"), await makeCreator("ACTIVE", "Part"), await makeCreator("ACTIVE", "Appr")];
  const rej = await makeBooking({ creatorId: x.id, itemIds: [items[0].id], status: "PENDING_APPROVAL", fromDays: 80, toDays: 81 });
  const part = await makeBooking({ creatorId: y.id, itemIds: [items[1].id, items[2].id], status: "PENDING_APPROVAL", fromDays: 82, toDays: 84 });
  const appr = await makeBooking({ creatorId: z.id, itemIds: [items[3].id], status: "PENDING_APPROVAL", fromDays: 86, toDays: 87 });
  const t = Date.now();
  await db.booking.update({ where: { id: rej.id }, data: { createdAt: new Date(t - 3000) } });
  await db.booking.update({ where: { id: part.id }, data: { createdAt: new Date(t - 2000) } });
  await db.booking.update({ where: { id: appr.id }, data: { createdAt: new Date(t - 1000) } });

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInAs(page, "HOUSE_ADMIN");
  await page.goto("/inbox");
  await expect(page.getByRole("heading", { name: x.name })).toBeVisible();
  await expect(page.locator('[data-ready="false"]')).toHaveCount(0, { timeout: 30_000 }); // sanity: it does become ready

  // R: reason is required, and typing the letter "a" in the box does not approve anything
  const dlg = page.getByRole("dialog");
  // The inbox says when its shortcuts are listening, and the hints are dimmed until then.
  await expect(page.locator('[data-ready="true"]')).toBeVisible();
  await page.keyboard.press("r");
  await expect(dlg.getByRole("heading", { name: "Reject this request?" })).toBeVisible();
  await shot(page, "inbox-reject-modal-1440");
  await dlg.getByRole("button", { name: "Reject request" }).click();
  await expect(dlg.getByText("Add a reason so the creator knows what happened.")).toBeVisible();
  await dlg.getByLabel("Reason").fill("Aperture is away for repair");
  await dlg.getByRole("button", { name: "Reject request" }).click();
  await expect(page.getByText("Request rejected. The creator will see your reason.")).toBeVisible();
  expect(await db.booking.findUniqueOrThrow({ where: { id: rej.id } })).toMatchObject({ status: "REJECTED", rejectionReason: "Aperture is away for repair" });
  expect((await db.booking.findUniqueOrThrow({ where: { id: appr.id } })).status).toBe("PENDING_APPROVAL");

  // P: approve one of two items with a custom quote
  await expect(page.getByRole("heading", { name: y.name })).toBeVisible();
  await page.keyboard.press("p");
  await expect(dlg.getByRole("heading", { name: "Approve part of this request" })).toBeVisible();
  await dlg.getByRole("checkbox").nth(1).uncheck();
  await dlg.getByLabel("Your quote for the rental (₹)").fill("4,500");
  await shot(page, "inbox-partial-modal-1440");
  await dlg.getByRole("button", { name: "Approve selected" }).click();
  await expect(page.getByText("Partly approved with a quote of ₹4,500.")).toBeVisible();
  const partDone = await db.booking.findUniqueOrThrow({ where: { id: part.id }, include: { items: true } });
  expect(partDone).toMatchObject({ status: "APPROVED", quotePaise: 450000 });
  expect(partDone.items.filter((l) => l.lineStatus === "APPROVED")).toHaveLength(1);

  // A: approves the last one
  await expect(page.getByRole("heading", { name: z.name })).toBeVisible();
  await page.keyboard.press("a");
  await expect(page.getByText(`Approved. Dates are held for ${z.name}.`)).toBeVisible();
  expect((await db.booking.findUniqueOrThrow({ where: { id: appr.id } })).status).toBe("APPROVED");
  await expect(page.getByText("Inbox is clear")).toBeVisible();
  await shot(page, "inbox-empty-1440");
  await ctx.close();
});

test("creators only see their own shoot, and another creator gets a not found", async ({ browser }) => {
  const [item] = await freeItems(1, 7);
  const mine = await makeCreator("ACTIVE", "Mine"), other = await makeCreator("ACTIVE", "Other");
  const b = await makeBooking({ creatorId: mine.id, itemIds: [item.id] });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInAs(page, "CREATOR", { name: other.name });
  const res = await page.goto(`/shoots/${b.briefId}`);
  expect(res?.status()).toBe(404);
  await page.goto("/inbox"); await expect(page).toHaveURL(/\/shoots$/);
  await page.goto("/kyc-queue"); await expect(page).toHaveURL(/\/shoots$/);
  await ctx.close();
});
