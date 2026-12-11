"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { decideKyc } from "@/lib/db/creators";
import { sendKit } from "@/lib/db/bookings";

const uuid = z.string().uuid();

export async function decideKycAction(creatorId: string, decision: "ACTIVE" | "REJECTED", reason?: string) {
  const ops = await requireRole("OPS");
  const input = z.object({ creatorId: uuid, decision: z.enum(["ACTIVE", "REJECTED"]), reason: z.string().max(300).optional() }).safeParse({ creatorId, decision, reason });
  if (!input.success) return { ok: false as const, message: "Something is off with that request." };
  const r = await decideKyc(ops, input.data.creatorId, input.data.decision, input.data.reason ?? (input.data.decision === "REJECTED" ? "We could not read your ID clearly." : undefined));
  revalidatePath("/kyc-queue");
  return r;
}

export async function sendKitAction(args: { briefId: string; houseId: string; itemIds: string[] }) {
  const ops = await requireRole("OPS");
  const input = z.object({ briefId: uuid, houseId: uuid, itemIds: z.array(uuid).min(1, "Add at least one item to the kit.").max(40) }).safeParse(args);
  if (!input.success) return { ok: false as const, message: input.error.issues[0]?.message ?? "Something is off with that kit." };
  const r = await sendKit(ops, input.data);
  revalidatePath("/kit-queue");
  return r;
}
