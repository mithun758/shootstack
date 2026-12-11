"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db/client";
import { createAgencyLink, simulatePayment, startCreatorPayment } from "@/lib/db/payments";
import { appOrigin } from "@/lib/services/origin";

const uuid = z.string().uuid();

export async function createAgencyLinkAction(bookingId: string) {
  const user = await requireRole("CREATOR");
  const id = uuid.safeParse(bookingId);
  if (!id.success) return { ok: false as const, message: "We could not find that booking." };
  // No revalidatePath here: the panel shows the returned link straight away, and waiting for the whole page to render
  // on the server first would add seconds. The panel's periodic refresh keeps the rest in step.
  return createAgencyLink(user, id.data, await appOrigin());
}

export async function startCreatorPaymentAction(bookingId: string) {
  const user = await requireRole("CREATOR");
  const id = uuid.safeParse(bookingId);
  if (!id.success) return { ok: false as const, message: "We could not find that booking." };
  return startCreatorPayment(user, id.data);
}

/** Development only: stands in for the gateway after the creator presses pay. */
export async function simulateCreatorPaymentAction(groupRef: string) {
  const user = await requireRole("CREATOR");
  const ref = z.string().min(8).max(80).safeParse(groupRef);
  if (!ref.success) return { ok: false as const, message: "Something is off with that payment." };
  const mine = await db.payment.findFirst({ where: { groupRef: ref.data, booking: { creatorId: user.id } }, select: { id: true } });
  if (!mine) return { ok: false as const, message: "We could not find that payment." };
  const r = await simulatePayment(ref.data, await appOrigin()).catch(() => ({ status: 500, body: { ok: false, result: "unavailable" } }));
  revalidatePath("/shoots/[id]", "page");
  return r.body.ok ? { ok: true as const } : { ok: false as const, message: "The test payment did not go through." };
}
