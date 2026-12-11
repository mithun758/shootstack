import { describe, expect, it } from "vitest";
import { render, whatsappText, type NotificationType, type Payload } from "@/lib/domain/notifications";
import { pickupReminderDue, pickupReminderOpensAt } from "@/lib/domain/reminders";

const base: Payload = {
  code: "SS-4F7K2", houseName: "Frame & Flare Rentals", renter: "Ananya Rao", items: 3, pickupAt: "2026-12-14T04:30:00Z", returnAt: "2026-12-16T04:30:00Z",
  pickupLocation: "Ground floor, Indiranagar", quotePaise: 450000, amountPaise: 2500000, kind: "DEPOSIT", reason: "Booked for another shoot", stage: 1,
  lateFeePaise: 200000, outstanding: ["Sony FX3"], itemName: "Sony FX3", nextCode: "SS-9ZZZZ", nextStart: "2026-12-15T04:30:00Z", totalPaise: 200000,
  refundedPaise: 2300000, deductedPaise: 200000, refundPaise: 2300000, href: "/shoots/abc", when: "tomorrow", partial: false,
};
const ALL: NotificationType[] = ["NEW_REQUEST", "REQUEST_SENT", "KIT_READY", "KYC_ACTIVE", "KYC_REJECTED", "BOOKING_APPROVED", "BOOKING_REJECTED", "BOOKING_CANCELLED", "PAYMENT_RECEIVED", "BOOKING_FUNDED", "PICKUP_REMINDER", "PICKED_UP", "RETURNED", "OVERDUE_REMINDER", "OVERDUE_ALERT", "NEXT_BOOKING_AT_RISK", "CONCERN_RAISED", "CONCERN_RESPONDED", "CONCERN_SETTLED", "DEPOSIT_RELEASED", "REFUND_PENDING"];

describe("every message", () => {
  it("has a title, a body and a place to go", () => {
    for (const t of ALL) {
      const r = render(t, base);
      expect(r.title.length, t).toBeGreaterThan(3);
      expect(r.body.length, t).toBeGreaterThan(10);
      expect(r.href.startsWith("/"), t).toBe(true);
    }
  });
  it("never blames, never shouts, never leaks a phone number", () => {
    for (const t of ALL) {
      const r = render(t, { ...base, stage: 2, items: ["Sony FX3"], outstanding: ["Sony FX3", "Aputure 300d", "DJI RS 3"] });
      const text = `${r.title} ${r.body}`;
      expect(text, t).not.toMatch(/you (failed|damaged|broke|forgot|are late|were late)|your fault|\bblame\b|!!|[A-Z]{6,}/);
      expect(text, t).not.toMatch(/\+91|\d{10}/);
      expect(text, t).not.toMatch(/undefined|null|NaN|\[object/);
    }
  });
  it("is robust when details are missing", () => {
    for (const t of ALL) expect(() => render(t, {}), t).not.toThrow();
    expect(render("BOOKING_REJECTED", { code: "SS-1" }).body).toBe("the house could not take SS-1.");
  });
});

describe("specific copy", () => {
  it("states money in rupees and times in India", () => {
    expect(render("BOOKING_APPROVED", { ...base, partial: true }).body).toBe("Frame & Flare Rentals approved some items with a quote of ₹4,500. Your dates are held.");
    expect(render("PAYMENT_RECEIVED", { ...base, payer: "AGENCY" }).body).toBe("₹25,000 received for SS-4F7K2 from the agency.");
    expect(render("BOOKING_FUNDED", base).body).toBe("SS-4F7K2 is fully paid. Pickup is 14 Dec 2026, 10:00 am at Ground floor, Indiranagar.");
  });
  it("escalates the overdue reminders without scolding", () => {
    expect(render("OVERDUE_REMINDER", { ...base, stage: 0 })).toMatchObject({ title: "Return due now", tone: "warning" });
    expect(render("OVERDUE_REMINDER", { ...base, stage: 1 })).toMatchObject({ title: "Return is 2 hours past due", tone: "alert" });
    expect(render("OVERDUE_REMINDER", { ...base, stage: 2 }).title).toBe("Return is a day past due");
    expect(render("OVERDUE_REMINDER", { ...base, stage: 1 }).body).toContain("Late fee so far: ₹2,000.");
    expect(render("OVERDUE_REMINDER", { ...base, stage: 0, lateFeePaise: 0 }).body).not.toContain("Late fee");
  });
  it("tells a creator about a damage concern in the house's words, with the sum", () => {
    expect(render("CONCERN_RAISED", { ...base, items: ["Sony 24-70mm"] }).body).toBe("Frame & Flare Rentals raised a concern on Sony 24-70mm for ₹2,000. You can respond once.");
  });
  it("distinguishes a clean release from a deduction", () => {
    expect(render("DEPOSIT_RELEASED", { ...base, deductedPaise: 0, refundedPaise: 2500000 }).body).toBe("Your full deposit of ₹25,000 has been returned for SS-4F7K2.");
    expect(render("DEPOSIT_RELEASED", base).title).toBe("Deposit settled");
  });
  it("says today or tomorrow for a pickup", () => {
    expect(render("PICKUP_REMINDER", { ...base, when: "today" }).title).toBe("Pickup today");
    expect(render("PICKUP_REMINDER", base).title).toBe("Pickup tomorrow");
  });
  it("speaks to the house differently from the creator when the gear is back", () => {
    expect(render("RETURNED", { ...base, audience: "house" }).title).toBe("Gear is back and ready to inspect");
    expect(render("RETURNED", base).title).toBe("Gear is back");
  });
  it("shortens a long list of items", () => {
    expect(render("OVERDUE_ALERT", { ...base, outstanding: ["A", "B", "C", "D"] }).body).toBe("Ananya Rao has not returned A, B and 2 more yet.");
  });
  it("formats WhatsApp text with a link", () => {
    expect(whatsappText(render("KIT_READY", base), "https://app.test")).toBe("Your kit is ready\nWe have put a kit together from Frame & Flare Rentals. Review it and choose your dates.\nhttps://app.test/shoots/abc");
  });
});

describe("pickup reminder: from 9 am IST the day before, once", () => {
  const pickup = new Date("2026-12-14T04:30:00Z"); // 14 Dec, 10:00 am IST
  it("opens at 9:00 am IST on the 13th", () => expect(pickupReminderOpensAt(pickup).toISOString()).toBe("2026-12-13T03:30:00.000Z"));
  it("is not due before the window", () => expect(pickupReminderDue(new Date("2026-12-13T03:29:00Z"), pickup, false)).toEqual({ due: false }));
  it("is due from the moment it opens, and says tomorrow", () => {
    expect(pickupReminderDue(new Date("2026-12-13T03:30:00Z"), pickup, false)).toEqual({ due: true, when: "tomorrow" });
    expect(pickupReminderDue(new Date("2026-12-13T17:00:00Z"), pickup, false)).toEqual({ due: true, when: "tomorrow" }); // late evening IST, still the day before
  });
  it("is never sent twice", () => expect(pickupReminderDue(new Date("2026-12-13T10:00:00Z"), pickup, true)).toEqual({ due: false }));
  it("says today when the booking was confirmed on the day, and stops at the pickup", () => {
    expect(pickupReminderDue(new Date("2026-12-14T02:00:00Z"), pickup, false)).toEqual({ due: true, when: "today" });
    expect(pickupReminderDue(new Date("2026-12-14T04:30:00Z"), pickup, false)).toEqual({ due: false });
    expect(pickupReminderDue(new Date("2026-12-15T04:30:00Z"), pickup, false)).toEqual({ due: false });
  });
  it("counts the day in India, not in UTC", () => {
    // A pickup at 1:00 am IST on the 14th is still the 13th in UTC. The reminder window is still 9 am IST on the 13th.
    const early = new Date("2026-12-13T19:30:00Z");
    expect(pickupReminderOpensAt(early).toISOString()).toBe("2026-12-13T03:30:00.000Z");
  });
});
