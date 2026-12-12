import { describe, expect, it } from "vitest";
import { EVENT_MAP, channelFor, noticeFor, rowFor, scope, scopesFor, type EventContext, type EventKey } from "@/lib/events";

const ctx: EventContext = { bookingId: "b1", code: "SS-4F7K2", briefId: "br1", renterId: "u-ren", renterName: "Ananya Rao", houseId: "h1", houseName: "Frame & Flare", itemName: "Sony FX3", text: "Zoom ring sticks", at: "2026-12-14T08:30:00Z" };

describe("the event map covers every row of the brief", () => {
  const rows = ["1", "2a", "2b", "3", "4a", "4b", "4c", "5-6", "7", "8", "9", "10", "11", "12a", "12b", "13", "14", "15", "16", "17a", "17b", "18a", "18b", "18c", "18d", "19", "20", "21", "22"]; // 17 onwards: the warehouse rows
  it("has an entry for each", () => { expect([...new Set(EVENT_MAP.map((e) => e.row))].sort()).toEqual([...rows].sort()); });
  it("has a unique key for each entry", () => { expect(new Set(EVENT_MAP.map((e) => e.key)).size).toBe(EVENT_MAP.length); });
});

describe("the warehouse rows", () => {
  const ctx = { bookingId: "b1", code: "SS-AAAAA", briefId: "br1", renterId: "u1", renterName: "Aarav Shah", houseId: "h1", houseName: "Frame & Flare" };
  it("tells the customer how packing is going, and that the order is ready", () => {
    expect(noticeFor("pick.scanned", "renter", ctx, { done: 2, total: 5, itemName: "Sony FX3" })?.rendered.title).toBe("Packing · 2 / 5");
    expect(noticeFor("pick.scanned", "renter", ctx, { done: 5, total: 5, itemName: "Sony FX3" })?.rendered.title).toBe("Your kit is packed");
    expect(noticeFor("order.ready", "renter", ctx, { items: ["Sony FX3", "Aputure 300d II"], pickupLocation: "Ground floor" })?.rendered).toMatchObject({ title: "Your kit is packed and ready", href: "/shoots/br1" });
  });
  it("offers a change to the customer with the differences, and tells the admin first", () => {
    expect(noticeFor("substitution.proposed", "admin", ctx, { fromName: "A", toName: "B" })?.type).toBe("SUBSTITUTION_FOR_APPROVAL");
    const n = noticeFor("substitution.approved", "renter", ctx, { fromName: "Aputure 300d II", toName: "Amaran 200x", priceDiffPaise: -330000, depositDiffPaise: -1575000 });
    expect(n?.rendered.title).toBe("One item changed"); expect(n?.rendered.body).toContain("Aputure 300d II → Amaran 200x"); expect(n?.rendered.body).toContain("−₹3,300");
    expect(noticeFor("substitution.declined", "admin", ctx, { toName: "B" })?.rendered.tone).toBe("alert");
  });
  it("alerts the admin to a problem, and counts handover and return scans for the customer", () => {
    expect(noticeFor("job.problem", "admin", ctx, { text: "Missing from its bin" })?.rendered.tone).toBe("alert");
    expect(noticeFor("return.scanned", "renter", ctx, { done: 3, total: 5, itemName: "x" })?.rendered.title).toBe("Returned · 3 / 5");
    expect(noticeFor("handover.scanned", "renter", ctx, { done: 1, total: 5, itemName: "x" })?.rendered.title).toBe("Handed over · 1 / 5");
  });
});

describe("who is told, and what", () => {
  const cases: [EventKey, "admin" | "renter", string | null, RegExp | null][] = [
    ["renter.signed_up", "admin", "KYC_SUBMITTED", /^\/renters$/], ["renter.signed_up", "renter", null, null],
    ["kyc.approved", "renter", "KYC_ACTIVE", /^\/shoots$/], ["kyc.rejected", "renter", "KYC_REJECTED", /^\/shoots$/],
    ["order.placed", "admin", "NEW_REQUEST", /^\/inbox$/], ["order.placed", "renter", "REQUEST_SENT", /^\/shoots\/br1$/],
    ["order.approved", "renter", "BOOKING_APPROVED", /^\/shoots\/br1$/], ["order.approved", "admin", null, null],
    ["order.partly_approved", "renter", "ORDER_PARTLY_APPROVED", /^\/shoots\/br1$/], ["order.rejected", "renter", "BOOKING_REJECTED", /^\/shoots\/br1$/],
    ["payment.received", "admin", "PAYMENT_RECEIVED", /^\/inbox$/], ["payment.received", "renter", "PAYMENT_RECEIVED", /^\/shoots\/br1$/],
    ["order.funded", "admin", "BOOKING_FUNDED", /^\/today$/], ["order.funded", "renter", "BOOKING_FUNDED", /^\/shoots\/br1$/],
    ["pickup.reminder", "admin", "PICKUP_REMINDER", /^\/today$/], ["pickup.reminder", "renter", "PICKUP_REMINDER", /^\/shoots\/br1$/],
    ["order.picked_up", "admin", "PICKED_UP", /^\/today$/], ["order.picked_up", "renter", "PICKED_UP", /^\/shoots\/br1$/],
    ["issue.reported", "admin", "ISSUE_REPORTED", /^\/concerns$/], ["issue.reported", "renter", "ISSUE_RECORDED", /^\/shoots\/br1$/],
    ["order.overdue", "admin", "OVERDUE_ALERT", /^\/concerns$/], ["order.overdue", "renter", "OVERDUE_REMINDER", /^\/shoots\/br1$/],
    ["order.returned", "admin", "RETURNED", /^\/concerns$/], ["order.returned", "renter", "RETURNED", /^\/shoots\/br1$/],
    ["inspection.ok", "renter", "DEPOSIT_RELEASED", /^\/shoots\/br1$/],
    ["concern.raised", "renter", "CONCERN_RAISED", /^\/shoots\/br1$/],
    ["concern.responded", "admin", "CONCERN_RESPONDED", /^\/concerns$/], ["concern.responded", "renter", null, null],
    ["order.settled", "renter", "CONCERN_SETTLED", /^\/shoots\/br1$/],
    ["item.under_repair", "renter", "ITEM_UNAVAILABLE", /^\/shoots\/br1$/],
    ["passport.noted", "admin", null, null], ["passport.noted", "renter", null, null],
  ];
  it.each(cases)("%s → %s: %s", (key, who, type, href) => {
    const n = noticeFor(key, who, ctx);
    if (type === null) return expect(n).toBeNull();
    expect(n).not.toBeNull();
    expect(n!.type).toBe(type);
    expect(String(n!.payload.href)).toMatch(href!);
    expect(n!.rendered.title.length).toBeGreaterThan(3);
    expect(n!.rendered.href).toBe(n!.payload.href); // the message opens exactly where the event happened
  });
  it("opens the screen it is about, never a generic home", () => {
    for (const r of EVENT_MAP) for (const who of ["admin", "renter"] as const) { const n = noticeFor(r.key, who, ctx); if (n) expect(n.rendered.href).not.toBe("/"); }
  });
  it("says nothing it should not: no blame, and the words come from one place", () => {
    for (const r of EVENT_MAP) for (const who of ["admin", "renter"] as const) { const n = noticeFor(r.key, who, ctx); if (n) expect(n.rendered.body).not.toMatch(/you (failed|should have)|your fault/i); }
  });
  it("tells the renter what is wrong with a partly approved order and an unavailable item", () => {
    expect(noticeFor("order.partly_approved", "renter", ctx)!.rendered.body).toContain("Swap");
    expect(noticeFor("item.under_repair", "renter", ctx)!.rendered.body).toContain("Sony FX3");
  });
  it("carries a reported issue's words to the admin", () => { expect(noticeFor("issue.reported", "admin", ctx)!.rendered.body).toContain("Zoom ring sticks"); });
});

describe("who has to look again", () => {
  it("is the renter and the house for anything about an order", () => {
    for (const k of ["order.placed", "order.approved", "order.funded", "order.picked_up", "order.returned", "concern.raised", "concern.responded", "order.settled", "order.overdue"] as const)
      expect(scopesFor(k, ctx).sort(), k).toEqual([scope.house("h1"), scope.user("u-ren")].sort());
  });
  it("is every admin for a sign-up, and the renter too for a KYC decision", () => {
    expect(scopesFor("renter.signed_up", ctx)).toEqual(["admins"]);
    expect(scopesFor("kyc.approved", ctx).sort()).toEqual(["admins", "user:u-ren"]);
  });
  it("is the house for a repair block, and a renter whose draft holds the item", () => { expect(scopesFor("item.under_repair", ctx).sort()).toEqual(["house:h1", "user:u-ren"]); });
  it("never lists a scope twice or an empty one", () => { for (const r of EVENT_MAP) { const s = scopesFor(r.key, {}); expect(new Set(s).size).toBe(s.length); s.forEach((x) => expect(x).not.toMatch(/undefined|:$/)); } });
});

describe("broadcast channels", () => {
  it("are stable, different for each scope, and reveal nothing", () => {
    const a = channelFor("user:u-ren", "secret-secret-secret-1"), b = channelFor("user:u-ren", "secret-secret-secret-1");
    expect(a).toBe(b);
    expect(a).not.toBe(channelFor("user:u-other", "secret-secret-secret-1"));
    expect(a).not.toBe(channelFor("user:u-ren", "another-secret-value-2"));
    expect(a).toMatch(/^live:[0-9a-f]{32}$/);
    expect(a).not.toContain("u-ren");
  });
  it("is looked up by key", () => { expect(rowFor("order.placed").by).toBe("renter"); expect(() => rowFor("nope" as EventKey)).toThrow(); });
});
