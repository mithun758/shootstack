"use server";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { simulatePayment, startAgencyPayment } from "@/lib/db/payments";
import { devAuthEnabled } from "@/lib/auth/session";
import { appOrigin } from "@/lib/services/origin";

const token = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/);

/** Public. Anyone holding the link can ask to pay for that one booking, and nothing else. */
export async function fundShootAction(t: string) {
  const parsed = token.safeParse(t);
  if (!parsed.success) return { ok: false as const, message: "This link is not valid." };
  return startAgencyPayment(parsed.data, await appOrigin());
}

/** Development only: the test page that stands in for the provider's hosted checkout. */
export async function simulateAgencyPaymentAction(ref: string) {
  if (!devAuthEnabled()) return { ok: false as const, message: "Not available." };
  const r = z.string().regex(/^sim_plink_[a-f0-9]{10,}$/).safeParse(ref);
  if (!r.success) return { ok: false as const, message: "This test payment is not valid." };
  const origin = await appOrigin();
  const res = await simulatePayment(r.data, origin).catch(() => ({ status: 500, body: { ok: false, result: "unavailable" } }));
  if (!res.body.ok) return { ok: false as const, message: "The test payment did not go through." };
  const p = await db.payment.findFirst({ where: { groupRef: r.data }, select: { booking: { select: { payToken: true } } } });
  return { ok: true as const, url: `${origin}/pay/${p?.booking.payToken}?paid=1` };
}
