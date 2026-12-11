"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHouseId, requireRole } from "@/lib/auth/guards";
import { getReturnDetail, raiseConcern, releaseDeposit, retryRefund, settleConcern } from "@/lib/db/inspections";

const uuid = z.string().uuid();
const refresh = () => { revalidatePath("/concerns"); revalidatePath("/deposits"); };

export async function loadReturnAction(bookingId: string) {
  const user = await requireRole("HOUSE_ADMIN");
  const id = uuid.safeParse(bookingId);
  return id.success ? getReturnDetail(requireHouseId(user), id.data) : null;
}

export async function releaseDepositAction(bookingId: string) {
  const user = await requireRole("HOUSE_ADMIN");
  const id = uuid.safeParse(bookingId);
  if (!id.success) return { ok: false as const, message: "We could not find that booking." };
  const r = await releaseDeposit(user, id.data);
  refresh();
  return r;
}

const lineSchema = z.object({
  itemId: uuid, description: z.string().max(500), amountPaise: z.number().int().max(2_000_000_000),
  evidencePaths: z.array(z.string().max(300)).max(8),
});

export async function raiseConcernAction(bookingId: string, lines: unknown) {
  const user = await requireRole("HOUSE_ADMIN");
  const input = z.object({ bookingId: uuid, lines: z.array(lineSchema).min(1).max(20) }).safeParse({ bookingId, lines });
  if (!input.success) return { ok: false as const, message: "Check the items, amounts and photos, then try again." };
  const r = await raiseConcern(user, input.data.bookingId, input.data.lines);
  refresh();
  return r;
}

export async function settleConcernAction(bookingId: string, finals: unknown) {
  const user = await requireRole("HOUSE_ADMIN");
  const input = z.object({ bookingId: uuid, finals: z.array(z.object({ itemId: uuid, amountPaise: z.number().int().min(0).max(2_000_000_000) })).min(1).max(20) }).safeParse({ bookingId, finals });
  if (!input.success) return { ok: false as const, message: "Check the amounts, then try again." };
  const r = await settleConcern(user, input.data.bookingId, input.data.finals);
  refresh();
  return r;
}

export async function retryRefundAction(bookingId: string) {
  const user = await requireRole("HOUSE_ADMIN");
  const id = uuid.safeParse(bookingId);
  if (!id.success) return { ok: false as const, message: "We could not find that booking." };
  const r = await retryRefund(user, id.data);
  refresh();
  return r;
}
