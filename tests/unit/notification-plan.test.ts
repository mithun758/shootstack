import { describe, expect, it } from "vitest";
import { planStatusNotifications, type PlanBooking } from "@/lib/domain/notification-plan";
import { render } from "@/lib/domain/notifications";
import type { BookingEvent } from "@/lib/domain/booking";

const b: PlanBooking = { id: "b1", code: "SS-4F7K2", briefId: "br1", renter: "Ananya Rao", houseName: "Frame & Flare", pickupLocation: "Indiranagar", pickupAt: new Date("2026-12-14T04:30:00Z"), returnAt: new Date("2026-12-16T04:30:00Z"), itemCount: 3 };
const EVENTS: BookingEvent[] = ["SUBMIT", "APPROVE", "REJECT", "FUND", "PICK_UP", "RETURN", "INSPECT", "SETTLE", "CANCEL"];

describe("status notifications", () => {
  it("every status change tells someone, except the two that the deposit messages already cover", () => {
    for (const e of EVENTS) {
      const plan = planStatusNotifications(e, b, { reason: "x" });
      if (e === "INSPECT" || e === "SETTLE") expect(plan, e).toEqual([]);
      else expect(plan.length, e).toBeGreaterThan(0);
    }
  });
  it("a new request goes to the house, and the creator gets a receipt", () => {
    const plan = planStatusNotifications("SUBMIT", b);
    expect(plan.map((p) => `${p.audience}:${p.type}`)).toEqual(["house:NEW_REQUEST", "creator:REQUEST_SENT"]);
    expect(plan[0].payload).toMatchObject({ renter: "Ananya Rao", items: 3, href: "/inbox" });
  });
  it("approval and rejection go to the creator, with the reason", () => {
    expect(planStatusNotifications("APPROVE", b, { partial: true, quotePaise: 450000 })[0]).toMatchObject({ audience: "creator", type: "BOOKING_APPROVED", payload: { partial: true, quotePaise: 450000 } });
    expect(planStatusNotifications("REJECT", b, { reason: "Booked for another shoot" })[0]).toMatchObject({ type: "BOOKING_REJECTED", payload: { reason: "Booked for another shoot" } });
  });
  it("funding tells both sides where and when to meet", () => {
    const plan = planStatusNotifications("FUND", b);
    expect(plan.map((p) => p.audience).sort()).toEqual(["creator", "house"]);
    for (const p of plan) expect(render(p.type, p.payload).body).toContain("Indiranagar");
  });
  it("a return tells the creator it is being checked and the house to inspect it", () => {
    const [c, h] = planStatusNotifications("RETURN", b);
    expect(render(c.type, c.payload).title).toBe("Gear is back");
    expect(render(h.type, h.payload).title).toBe("Gear is back and ready to inspect");
    expect(h.payload.href).toBe("/concerns");
  });
  it("a cancellation tells the other side, not the person who cancelled", () => {
    for (const p of planStatusNotifications("CANCEL", b)) expect(p.excludeActor).toBe(true);
  });
  it("links a creator to their own shoot, falling back to the list", () => {
    expect(planStatusNotifications("APPROVE", b)[0].payload.href).toBe("/shoots/br1");
    expect(planStatusNotifications("APPROVE", { ...b, briefId: null })[0].payload.href).toBe("/shoots");
  });
  it("every planned message renders cleanly", () => {
    for (const e of EVENTS) for (const p of planStatusNotifications(e, b, { reason: "Booked", quotePaise: 100 })) {
      const r = render(p.type, p.payload);
      expect(`${r.title} ${r.body}`, `${e} ${p.type}`).not.toMatch(/undefined|null|NaN/);
    }
  });
});
