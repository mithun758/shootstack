import { describe, expect, it } from "vitest";
import { isAdult } from "@/lib/domain/age";

const now = new Date("2026-12-11T06:00:00Z"); // 11:30 am IST

describe("isAdult", () => {
  it("is false the day before the 18th birthday", () => expect(isAdult(new Date("2008-12-12T00:00:00Z"), now)).toBe(false));
  it("is true on the 18th birthday", () => expect(isAdult(new Date("2008-12-11T00:00:00Z"), now)).toBe(true));
  it("uses the IST date near midnight", () => {
    // 19:00 UTC on 10 Dec is already 11 Dec in India
    expect(isAdult(new Date("2008-12-10T19:00:00Z"), new Date("2026-12-10T19:00:00Z"))).toBe(true);
  });
});
