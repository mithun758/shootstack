import { z } from "zod";
import { isAdult } from "@/lib/domain/age";

/** 10 digit Indian mobile -> +91XXXXXXXXXX. Accepts spaces, dashes, +91 and 0 prefixes. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, "").replace(/^\+?91/, "").replace(/^0/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

export const maskPhone = (e164: string) => `${e164.slice(0, 5)}••••${e164.slice(-3)}`;

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80, "Keep your name under 80 characters"),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth").transform((v, ctx) => {
    const d = new Date(`${v}T00:00:00Z`);
    // JS rolls 31 Feb over to 3 Mar, so the date must survive a round trip unchanged.
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v || d.getUTCFullYear() < 1900 || d > new Date()) { ctx.addIssue({ code: "custom", message: "Enter a valid date of birth" }); return z.NEVER; }
    return d;
  }),
  phone: z.string().trim().min(1, "Enter your mobile number").transform((v, ctx) => {
    const p = normalisePhone(v);
    if (!p) { ctx.addIssue({ code: "custom", message: "Enter a 10 digit Indian mobile number" }); return z.NEVER; }
    return p;
  }),
  socialHandle: z.string().trim().transform((v) => v.replace(/^@/, "")).pipe(
    z.string().min(1, "Enter your social handle").max(30, "Keep your handle under 30 characters").regex(/^[A-Za-z0-9._]+$/, "Use letters, numbers, dots and underscores"),
  ).transform((v) => `@${v}`),
}).superRefine((v, ctx) => {
  // Enforced on the server from the date of birth. The form never decides this.
  if (v.dob instanceof Date && !isAdult(v.dob)) ctx.addIssue({ code: "custom", path: ["dob"], message: "You need to be 18 or over to sign up" });
});

/** An explicit tick. Anything else, including a missing field, is a no. */
export const consentFrom = (v: FormDataEntryValue | null | undefined): boolean => v === "on" || v === "true";

export const SHOOT_TYPES = ["product", "interview", "travel vlog", "food"] as const;
export const SHOOT_TYPE_LABEL: Record<(typeof SHOOT_TYPES)[number], string> = {
  product: "Product", interview: "Interview", "travel vlog": "Travel vlog", food: "Food",
};

export const briefSchema = z.object({
  shootType: z.enum(SHOOT_TYPES, { message: "Choose a shoot type" }),
  notes: z.string().trim().max(1000, "Keep your notes under 1,000 characters").optional().transform((v) => v || null),
});

export const FUNDING_MODES = ["AGENCY", "CREATOR"] as const;

export const DOC_MAX_BYTES = 5 * 1024 * 1024;

/** Identify the real file type from its first bytes. The browser's content-type is not trusted. */
export function sniffDocument(b: Uint8Array): { ext: string; type: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", type: "image/png" };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: "webp", type: "image/webp" };
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { ext: "pdf", type: "application/pdf" };
  return null;
}
