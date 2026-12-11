import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { cleanup, db, freeItems, houseZero, makeBooking, makeCreator, PNG, signInAs } from "./helpers";

/**
 * Every route that fetches a record by an id in its address, asked for somebody else's record.
 * Loading screens stream, and a streamed page has usually sent "200" before it knows the record is missing,
 * so each case checks the status code itself and that nothing of the record appears anywhere in the response,
 * both as a page and as the data Next sends for client navigation (which is always status 200, with the not-found
 * marker inside the stream, so that one is checked for the marker and for leaks).
 */
test.beforeAll(async () => { await cleanup(); });
test.afterAll(async () => { await cleanup(); await db.$disconnect(); });

async function asked(request: APIRequestContext, path: string) {
  const html = await request.get(path, { maxRedirects: 0, failOnStatusCode: false });
  const rsc = await request.get(path, { maxRedirects: 0, failOnStatusCode: false, headers: { RSC: "1" } });
  return { status: html.status(), rscStatus: rsc.status(), body: await html.text(), rscBody: await rsc.text() };
}
function expectNone(r: { body: string; rscBody: string }, secrets: string[]) {
  for (const s of secrets) { expect(r.body, `page leaked "${s}"`).not.toContain(s); expect(r.rscBody, `data leaked "${s}"`).not.toContain(s); }
}
const signedIn = (page: Page) => page.context().request;

test("a creator cannot open another creator's shoot: 404, and none of it in the response", async ({ browser }) => {
  test.setTimeout(180_000);
  const [item] = await freeItems(1, 5);
  const owner = await makeCreator("ACTIVE", "Owner"); const other = await makeCreator("ACTIVE", "Other");
  const b = await makeBooking({ creatorId: owner.id, itemIds: [item.id], status: "APPROVED", fromDays: 60, toDays: 61 });
  const secrets = [owner.name, b.code, item.name, item.serial];

  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await signInAs(page, "CREATOR", { name: other.name });
  const res = await asked(signedIn(page), `/shoots/${b.briefId}`);
  expect(res.status).toBe(404); expect(res.rscBody).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
  expectNone(res, secrets);
  // their own booking's id is not a shoot id either, and a malformed id is a plain 404
  for (const id of [b.id, "not-a-uuid", "00000000-0000-4000-8000-000000000000"]) {
    const r = await asked(signedIn(page), `/shoots/${id}`);
    expect(r.status, id).toBe(404); expectNone(r, secrets);
  }
  await ctx.close();

  // the control: the owner does get it
  const octx = await browser.newContext(); const op = await octx.newPage();
  await signInAs(op, "CREATOR", { name: owner.name });
  const mine = await asked(signedIn(op), `/shoots/${b.briefId}`);
  expect(mine.status).toBe(200); expect(mine.body).toContain(b.code);
  await octx.close();
});

test("the wrong role is turned away from a shoot and from a passport without being shown either", async ({ browser }) => {
  test.setTimeout(180_000);
  const [item] = await freeItems(1, 6);
  const owner = await makeCreator("ACTIVE", "Owner");
  const b = await makeBooking({ creatorId: owner.id, itemIds: [item.id], status: "APPROVED", fromDays: 62, toDays: 63 });

  const house = await (await browser.newContext()).newPage(); await signInAs(house, "HOUSE_ADMIN");
  const r1 = await asked(signedIn(house), `/shoots/${b.briefId}`);
  expect([307, 308, 303, 302, 404]).toContain(r1.status); expectNone(r1, [owner.name, b.code]);

  const creator = await (await browser.newContext()).newPage(); await signInAs(creator, "CREATOR", { name: owner.name });
  const r2 = await asked(signedIn(creator), `/passports/${item.id}`);
  expect([307, 308, 303, 302, 404]).toContain(r2.status); expectNone(r2, [item.name, item.serial]);

  const out = await browser.newContext(); // signed out
  const r3 = await asked(out.request, `/shoots/${b.briefId}`);
  expect([307, 308, 303, 302]).toContain(r3.status); expectNone(r3, [owner.name, b.code]);
  const r4 = await asked(out.request, `/passports/${item.id}`);
  expect([307, 308, 303, 302]).toContain(r4.status); expectNone(r4, [item.name, item.serial]);
});

test("a house cannot open the passport of another house's item: 404, and none of it in the response", async ({ browser }) => {
  test.setTimeout(120_000);
  const mineHouse = await houseZero();
  const theirs = await db.item.findFirstOrThrow({ where: { houseId: { not: mineHouse } }, orderBy: { serial: "asc" } });
  const mine = await db.item.findFirstOrThrow({ where: { houseId: mineHouse, status: "AVAILABLE" }, orderBy: { serial: "asc" } });

  const page = await (await browser.newContext()).newPage(); await signInAs(page, "HOUSE_ADMIN");
  const res = await asked(signedIn(page), `/passports/${theirs.id}`);
  expect(res.status).toBe(404); expect(res.rscBody).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
  expectNone(res, [theirs.name, theirs.serial]);
  for (const id of ["not-a-uuid", "00000000-0000-4000-8000-000000000000"]) {
    const r = await asked(signedIn(page), `/passports/${id}`);
    expect(r.status, id).toBe(404);
  }
  const ok = await asked(signedIn(page), `/passports/${mine.id}`); // the control
  expect(ok.status).toBe(200); expect(ok.body).toContain(mine.serial);
});

test("payment links: only the exact secret link opens, anything else is a 404 that shows nothing", async ({ browser }) => {
  test.setTimeout(120_000);
  const [item] = await freeItems(1, 7);
  const owner = await makeCreator("ACTIVE", "Payer");
  const token = `e2e${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}xyz`;
  const b = await makeBooking({ creatorId: owner.id, itemIds: [item.id], status: "APPROVED", fromDays: 64, toDays: 65, mode: "AGENCY", quotePaise: 400_000, payToken: token });
  const secrets = [owner.name, b.code, item.name, item.serial];

  const anon = await browser.newContext(); // the agency has no account
  const good = await asked(anon.request, `/pay/${token}`);
  expect(good.status).toBe(200); expect(good.body).toContain(owner.name); // the control: the link works
  for (const bad of [token.slice(0, -1), token + "x", token.toUpperCase(), "0".repeat(32), "../" + token, b.code, b.id]) {
    const r = await asked(anon.request, `/pay/${encodeURIComponent(bad)}`);
    expect(r.status, bad).toBe(404); expect(r.rscBody, bad).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
    // what the caller typed in the address comes back to them in development data, so it is not a leak
    expectNone(r, secrets.filter((x) => x !== bad));
  }
  // a signed-in house or creator gets no more than a stranger
  const creator = await (await browser.newContext()).newPage(); await signInAs(creator, "CREATOR", { name: owner.name });
  const r = await asked(signedIn(creator), `/pay/${b.id}`);
  expect(r.status).toBe(404); expectNone(r, secrets.filter((x) => x !== b.id));
});

test("the test checkout page is closed to guesses", async ({ browser }) => {
  const anon = await browser.newContext();
  for (const ref of ["sim_plink_deadbeefdeadbeef", "sim_plink_", "x", "../../etc/passwd"]) {
    const r = await asked(anon.request, `/pay/simulate/${encodeURIComponent(ref)}`);
    expect(r.status, ref).toBe(404);
  }
});

test("photo uploads: the wrong person gets a 403 or 404 and nothing of the booking", async ({ browser }) => {
  test.setTimeout(180_000);
  const [item] = await freeItems(1, 8);
  const owner = await makeCreator("ACTIVE", "Owner"); const other = await makeCreator("ACTIVE", "Other");
  const b = await makeBooking({ creatorId: owner.id, itemIds: [item.id], status: "APPROVED", fromDays: 66, toDays: 67 });
  const secrets = [owner.name, b.code, item.name, item.serial];
  const multipart = (fields: Record<string, string>) => ({ multipart: { ...fields, file: { name: "p.png", mimeType: "image/png", buffer: PNG } } });

  const signedOut = await browser.newContext();
  let r = await signedOut.request.post("/api/uploads/condition-photo", multipart({ bookingId: b.id, purpose: "EVIDENCE" }));
  expect(r.status()).toBe(401);

  const cp = await (await browser.newContext()).newPage(); await signInAs(cp, "CREATOR", { name: other.name });
  for (const purpose of ["RESPONSE", "EVIDENCE", "PICKUP"]) {
    r = await signedIn(cp).post("/api/uploads/condition-photo", multipart({ bookingId: b.id, purpose, itemId: item.id, shot: "front" }));
    expect([403, 404], purpose).toContain(r.status()); expect(await r.text()).not.toContain(owner.name);
  }
  r = await signedIn(cp).post("/api/uploads/item-photo", multipart({ itemId: item.id }));
  expect(r.status()).toBe(403);

  // a house that does not own the booking
  const otherHouse = await db.rentalHouse.findFirstOrThrow({ where: { id: { not: await houseZero() } } });
  await db.booking.update({ where: { id: b.id }, data: { houseId: otherHouse.id, status: "RETURNED_PENDING_INSPECTION" } });
  const hp = await (await browser.newContext()).newPage(); await signInAs(hp, "HOUSE_ADMIN");
  r = await signedIn(hp).post("/api/uploads/condition-photo", multipart({ bookingId: b.id, purpose: "EVIDENCE" }));
  expect(r.status()).toBe(403); const text = await r.text();
  for (const s of secrets) expect(text).not.toContain(s);
  r = await signedIn(hp).post("/api/uploads/item-photo", multipart({ itemId: (await db.item.findFirstOrThrow({ where: { houseId: otherHouse.id } })).id }));
  expect(r.status()).toBe(404);
});
