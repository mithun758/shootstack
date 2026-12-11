"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { beginScan, confirmHandover } from "@/lib/db/handovers";

const uuid = z.string().uuid();

export async function scanItemAction(args: { bookingId: string; phase: "PICKUP" | "RETURN"; code: string }) {
  const user = await requireRole("WAREHOUSE");
  const input = z.object({ bookingId: uuid, phase: z.enum(["PICKUP", "RETURN"]), code: z.string().trim().min(1, "Scan a label or type its code.").max(64) }).safeParse(args);
  if (!input.success) return { ok: false as const, code: "UNKNOWN_LABEL" as const, message: input.error.issues[0]?.message ?? "Scan a label or type its code." };
  return beginScan(user, input.data);
}

export async function confirmHandoverAction(args: { bookingId: string; itemId: string; phase: "PICKUP" | "RETURN"; checklist: Record<string, "present" | "missing">; photoPaths: string[]; condition: "OK" | "DAMAGED"; notes: string }) {
  const user = await requireRole("WAREHOUSE");
  const input = z.object({
    bookingId: uuid, itemId: uuid, phase: z.enum(["PICKUP", "RETURN"]),
    checklist: z.record(z.string().max(80), z.enum(["present", "missing"])), photoPaths: z.array(z.string().max(300)).max(8),
    condition: z.enum(["OK", "DAMAGED"]), notes: z.string().max(500),
  }).safeParse(args);
  if (!input.success) return { ok: false as const, message: "Something is off with that handover. Go back and check it.", errors: {} as Record<string, string> };
  return confirmHandover(user, input.data);
}
