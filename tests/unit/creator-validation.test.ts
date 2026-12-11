import { describe, expect, it, vi } from "vitest";
import { briefSchema, maskPhone, normalisePhone, signupSchema, sniffDocument } from "@/lib/validation/creator";

const ok = { name: "Ananya Rao", dob: "1998-03-14", phone: "98765 43210", socialHandle: "@ananya.frames" };

describe("normalisePhone", () => {
  it("normalises common formats", () => {
    for (const p of ["9876543210", "98765 43210", "+91 98765-43210", "09876543210", "919876543210"]) expect(normalisePhone(p)).toBe("+919876543210");
  });
  it("rejects bad numbers", () => {
    for (const p of ["12345", "5876543210", "98765432101", "abcdefghij", ""]) expect(normalisePhone(p)).toBeNull();
  });
  it("masks for logs and screens", () => expect(maskPhone("+919876543210")).toBe("+9198••••210"));
});

describe("signupSchema", () => {
  it("accepts a valid sign-up and cleans the handle", () => {
    const r = signupSchema.parse({ ...ok, socialHandle: "ananya.frames" });
    expect(r).toMatchObject({ name: "Ananya Rao", phone: "+919876543210", socialHandle: "@ananya.frames" });
  });
  it("enforces 18+ from the date of birth on the server", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-11T06:00:00Z"));
    const r17 = signupSchema.safeParse({ ...ok, dob: "2008-12-12" });
    expect(r17.success).toBe(false);
    if (!r17.success) expect(r17.error.issues[0]).toMatchObject({ path: ["dob"], message: "You need to be 18 or over to sign up" });
    expect(signupSchema.safeParse({ ...ok, dob: "2008-12-11" }).success).toBe(true);
    vi.useRealTimers();
  });
  it("rejects impossible dates and the future", () => {
    expect(signupSchema.safeParse({ ...ok, dob: "1998-02-31" }).success).toBe(false); // JS would roll this to 3 March
    expect(signupSchema.safeParse({ ...ok, dob: "1999-04-31" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, dob: "2000-02-29" }).success).toBe(true); // a real leap day
    expect(signupSchema.safeParse({ ...ok, dob: "2999-01-01" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, dob: "1800-01-01" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, dob: "" }).success).toBe(false);
  });
  it("rejects bad handles and short names", () => {
    expect(signupSchema.safeParse({ ...ok, socialHandle: "no spaces allowed" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, socialHandle: "@" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, name: "A" }).success).toBe(false);
  });
});

describe("briefSchema", () => {
  it("accepts a known shoot type and optional notes", () => {
    expect(briefSchema.parse({ shootType: "food" })).toEqual({ shootType: "food", notes: null });
    expect(briefSchema.parse({ shootType: "travel vlog", notes: " Goa, 3 days " }).notes).toBe("Goa, 3 days");
  });
  it("rejects an unknown shoot type", () => expect(briefSchema.safeParse({ shootType: "wedding" }).success).toBe(false));
});

describe("sniffDocument", () => {
  const b = (...n: number[]) => new Uint8Array([...n, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  it("identifies real types from bytes", () => {
    expect(sniffDocument(b(0xff, 0xd8, 0xff))?.type).toBe("image/jpeg");
    expect(sniffDocument(b(0x89, 0x50, 0x4e, 0x47))?.type).toBe("image/png");
    expect(sniffDocument(b(0x25, 0x50, 0x44, 0x46))?.type).toBe("application/pdf");
    expect(sniffDocument(new TextEncoder().encode("hello world, not a file"))).toBeNull();
  });
});
