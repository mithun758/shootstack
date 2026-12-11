import { z } from "zod";
import { validateDepositRule } from "@/lib/domain/deposit";

export const CATEGORIES = ["CAMERA", "LENS", "LIGHTING", "GIMBAL", "AUDIO"] as const;
export const CATEGORY_LABEL: Record<(typeof CATEGORIES)[number], string> = {
  CAMERA: "Camera", LENS: "Lens", LIGHTING: "Lighting", GIMBAL: "Gimbal", AUDIO: "Audio",
};

/** "12,500.50" -> 1250050 paise, with integer maths only (no float drift). */
export function parseRupeesToPaise(input: string): number | null {
  const clean = input.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

const MAX_PAISE = 2_000_000_000; // stays inside a 32 bit Int column

const rupees = (label: string) =>
  z.string().trim().min(1, `Enter the ${label}`).transform((v, ctx) => {
    const p = parseRupeesToPaise(v);
    if (p === null) { ctx.addIssue({ code: "custom", message: `Enter the ${label} as an amount, like 2,500` }); return z.NEVER; }
    if (p <= 0) { ctx.addIssue({ code: "custom", message: `The ${label} needs to be more than ₹0` }); return z.NEVER; }
    if (p > MAX_PAISE) { ctx.addIssue({ code: "custom", message: `That ${label} is too large` }); return z.NEVER; }
    return p;
  });

export const itemFormSchema = z.object({
  name: z.string().trim().min(2, "Enter the item name").max(80, "Keep the name under 80 characters"),
  category: z.enum(CATEGORIES, { message: "Choose a category" }),
  serial: z.string().trim().min(2, "Enter the serial number").max(40, "Keep the serial under 40 characters"),
  value: rupees("value"),
  dayRate: rupees("day rate"),
  depositType: z.enum(["FIXED", "PERCENT_OF_VALUE"]),
  depositAmount: z.string().trim().min(1, "Enter the deposit"),
  components: z.string().transform((v) => v.split("\n").map((l) => l.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(60, "Keep each component under 60 characters")).min(1, "List at least one component").max(30, "That is a lot of components. Keep it to 30")),
  status: z.enum(["AVAILABLE", "UNDER_REPAIR", "RETIRED"]),
}).transform((v, ctx) => {
  let depositAmount: number;
  if (v.depositType === "FIXED") {
    const p = parseRupeesToPaise(v.depositAmount);
    if (p === null) { ctx.addIssue({ code: "custom", path: ["depositAmount"], message: "Enter the deposit as an amount, like 5,000" }); return z.NEVER; }
    depositAmount = p;
  } else {
    if (!/^\d{1,3}$/.test(v.depositAmount.trim())) { ctx.addIssue({ code: "custom", path: ["depositAmount"], message: "Enter a whole percentage from 1 to 100" }); return z.NEVER; }
    depositAmount = Number(v.depositAmount.trim());
  }
  const bad = validateDepositRule({ type: v.depositType, amount: depositAmount } as never);
  if (bad) { ctx.addIssue({ code: "custom", path: ["depositAmount"], message: bad }); return z.NEVER; }
  if (v.depositType === "FIXED" && depositAmount > v.value) {
    ctx.addIssue({ code: "custom", path: ["depositAmount"], message: "The deposit cannot be more than the item's value" }); return z.NEVER;
  }
  return { ...v, depositAmount };
});

export type ItemInput = z.output<typeof itemFormSchema>;

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_PHOTOS_PER_ITEM = 8;
