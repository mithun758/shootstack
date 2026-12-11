import { describe, expect, it } from "vitest";
import { blockFeePaise, bookingLateFeePaise, dueReminderStage, isOverdue, lateBlocks, lateFeePaise, nextBookingAtRisk } from "@/lib/domain/lateFees";

const due = new Date("2026-12-14T04:30:00Z"); // 10:00 am IST
const at = (mins: number) => new Date(due.getTime() + mins * 60_000);
const GRACE = 60;

describe("lateBlocks: grace first, then started 24 hour blocks from the due time", () => {
  it("is zero on time, early, and through the grace period (inclusive)", () => {
    expect(lateBlocks(due, at(-30), GRACE)).toBe(0);
    expect(lateBlocks(due, at(0), GRACE)).toBe(0);
    expect(lateBlocks(due, at(59), GRACE)).toBe(0);
    expect(lateBlocks(due, at(60), GRACE)).toBe(0);
  });
  it("one block the moment grace is over, until 24 hours from the due time", () => {
    expect(lateBlocks(due, at(61), GRACE)).toBe(1);
    expect(lateBlocks(due, at(23 * 60), GRACE)).toBe(1);
    expect(lateBlocks(due, at(24 * 60), GRACE)).toBe(1);
  });
  it("a second block starts one minute past 24 hours, a third past 48", () => {
    expect(lateBlocks(due, at(24 * 60 + 1), GRACE)).toBe(2);
    expect(lateBlocks(due, at(48 * 60), GRACE)).toBe(2);
    expect(lateBlocks(due, at(48 * 60 + 1), GRACE)).toBe(3);
  });
  it("counts 24 hour blocks, not calendar days: crossing midnight IST adds nothing", () => {
    // due 10:00 IST. 11:00 pm IST the same day is 13 hours late: still block 1. 12:30 am IST next day is 14.5 h: still block 1.
    expect(lateBlocks(due, new Date("2026-12-14T17:30:00Z"), GRACE)).toBe(1); // 11:00 pm IST
    expect(lateBlocks(due, new Date("2026-12-14T19:00:00Z"), GRACE)).toBe(1); // 12:30 am IST on the 15th
    expect(lateBlocks(due, new Date("2026-12-15T04:31:00Z"), GRACE)).toBe(2); // 10:01 am IST on the 15th
  });
  it("honours a different grace, including none", () => {
    expect(lateBlocks(due, at(15), 0)).toBe(1);
    expect(lateBlocks(due, at(0), 0)).toBe(0);
    expect(lateBlocks(due, at(120), 180)).toBe(0);
    expect(lateBlocks(due, at(181), 180)).toBe(1);
  });
});

describe("fees", () => {
  it("is the day rate times the house percentage per block, in whole paise", () => {
    expect(blockFeePaise(650000, 50)).toBe(325000);
    expect(blockFeePaise(333, 50)).toBe(167); // 166.5 rounds half up
  });
  it("multiplies by blocks", () => {
    expect(lateFeePaise({ dayRatePaise: 650000, pct: 50, returnAt: due, until: at(25 * 60), graceMinutes: GRACE })).toBe(650000);
    expect(lateFeePaise({ dayRatePaise: 650000, pct: 50, returnAt: due, until: at(30), graceMinutes: GRACE })).toBe(0);
  });
  it("charges each item to its own return time, and the rest to now", () => {
    const fee = bookingLateFeePaise(
      [{ dayRatePaise: 200000, returnedAt: at(30) }, { dayRatePaise: 400000, returnedAt: at(25 * 60) }, { dayRatePaise: 100000, returnedAt: null }],
      { returnAt: due, now: at(49 * 60), pct: 50, graceMinutes: GRACE },
    );
    // item 1 on time: 0. item 2: 2 blocks of 200000. item 3: 3 blocks of 50000.
    expect(fee).toBe(0 + 2 * 200000 + 3 * 50000);
  });
});

describe("overdue flag", () => {
  it("is set only after the due time and only while something is still out", () => {
    expect(isOverdue(at(-1), due, false)).toBe(false);
    expect(isOverdue(at(0), due, false)).toBe(false);
    expect(isOverdue(at(1), due, false)).toBe(true);
    expect(isOverdue(at(500), due, true)).toBe(false);
  });
});

describe("reminders: at the due time, 2 hours after, and a day after, each once", () => {
  it("none before the due time", () => expect(dueReminderStage(at(-1), due, null)).toBeNull());
  it("stage 0 at the due time", () => expect(dueReminderStage(at(0), due, null)).toBe(0));
  it("does not repeat a stage however often the check runs", () => {
    expect(dueReminderStage(at(15), due, at(0))).toBeNull();
    expect(dueReminderStage(at(105), due, at(15))).toBeNull();
  });
  it("moves on to stage 1 at +2 h and stage 2 at +24 h", () => {
    expect(dueReminderStage(at(120), due, at(0))).toBe(1);
    expect(dueReminderStage(at(24 * 60), due, at(120))).toBe(2);
    expect(dueReminderStage(at(48 * 60), due, at(24 * 60))).toBeNull();
  });
  it("catches up to the latest stage if the job missed a window", () => {
    expect(dueReminderStage(at(30 * 60), due, null)).toBe(2);
  });
});

describe("next booking at risk", () => {
  const now = new Date("2026-12-15T04:30:00Z");
  it("flags a next booking starting within 48 hours, including already started", () => {
    expect(nextBookingAtRisk(new Date(now.getTime() + 47 * 3600_000), now)).toBe(true);
    expect(nextBookingAtRisk(new Date(now.getTime() + 48 * 3600_000), now)).toBe(true);
    expect(nextBookingAtRisk(new Date(now.getTime() - 3600_000), now)).toBe(true);
  });
  it("does not flag later ones or none", () => {
    expect(nextBookingAtRisk(new Date(now.getTime() + 49 * 3600_000), now)).toBe(false);
    expect(nextBookingAtRisk(null, now)).toBe(false);
  });
});
