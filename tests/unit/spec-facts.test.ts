import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** The landing page's spec table reads the build. These are the values it must read today; if the build changes, so must the page. */
describe("landing spec facts", async () => {
  const { specFacts } = await import("@/lib/landing/spec-facts");
  const { left, right } = specFacts();
  const all = Object.fromEntries([...left, ...right].map((f) => [f.label, f.value]));

  it("has twenty-four rows in two balanced columns", () => { expect(left).toHaveLength(12); expect(right).toHaveLength(12); });
  it("never prints a value it could not verify", () => { expect(Object.values(all).filter((v) => v.includes("UNVERIFIED") || v.includes("NaN"))).toEqual([]); });
  it.each([
    ["Photos per handover, minimum", "4"], ["Photos per handover, maximum", "8"], ["Buffer after each return", "4 H"], ["Late-fee grace", "60 MIN"],
    ["Late-fee block", "24 H"], ["Deposit states", "4"], ["Booking states", "10"], ["Deposit rounding", "WHOLE ₹, HALF UP"], ["Money stored as", "INTEGER PAISE"],
    ["Overlapping bookings", "BLOCKED IN THE DATABASE"], ["Pickup reminder", "09:00 IST, DAY BEFORE"], ["Times stored in UTC, shown in", "IST"],
    ["ID document link lasts", "5 MIN"], ["Upload limit", "5 MB"], ["Minimum renter age", "18"], ["Payment webhook signature", "HMAC SHA-256"],
    ["Duplicate webhooks", "IGNORED"], ["Passport entries", "APPEND ONLY"], ["Scan time comes from", "THE SERVER CLOCK"], ["Notification channels", "2"],
    ["WhatsApp send attempts", "5"], ["Kit templates", "4"], ["Items in the demo catalogue", "40"], ["Rental houses in the demo", "1"],
  ])("%s is %s", (label, value) => { expect(all[label]).toBe(value); });
});
