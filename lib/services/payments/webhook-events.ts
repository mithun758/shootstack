import { z } from "zod";

const entity = z.object({ id: z.string() }).passthrough();
const eventSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment_link: z.object({ entity: entity.extend({ amount_paid: z.number().optional(), amount: z.number().optional() }) }).optional(),
    order: z.object({ entity: entity.extend({ amount_paid: z.number().optional(), amount: z.number().optional() }) }).optional(),
    payment: z.object({ entity: entity.extend({ order_id: z.string().nullish(), amount: z.number().optional() }) }).optional(),
  }).passthrough(),
}).passthrough();

export type NormalisedEvent =
  | { type: "paid"; groupRef: string; paidPaise: number; providerPaymentId: string | null }
  | { type: "closed"; groupRef: string; reason: "expired" | "cancelled" }
  | { type: "ignored"; event: string };

/** Reduces Razorpay's several event shapes to the three things we act on. Anything else is recorded and ignored. */
export function normaliseEvent(raw: unknown): NormalisedEvent | { type: "invalid" } {
  const parsed = eventSchema.safeParse(raw);
  if (!parsed.success) return { type: "invalid" };
  const { event, payload } = parsed.data;
  const pay = payload.payment?.entity;

  switch (event) {
    case "payment_link.paid": {
      const link = payload.payment_link?.entity;
      const paid = link?.amount_paid ?? pay?.amount;
      return link && typeof paid === "number" ? { type: "paid", groupRef: link.id, paidPaise: paid, providerPaymentId: pay?.id ?? null } : { type: "invalid" };
    }
    case "order.paid": {
      const order = payload.order?.entity;
      const paid = order?.amount_paid ?? pay?.amount;
      return order && typeof paid === "number" ? { type: "paid", groupRef: order.id, paidPaise: paid, providerPaymentId: pay?.id ?? null } : { type: "invalid" };
    }
    case "payment.captured":
      return pay?.order_id && typeof pay.amount === "number" ? { type: "paid", groupRef: pay.order_id, paidPaise: pay.amount, providerPaymentId: pay.id } : { type: "ignored", event };
    case "payment_link.expired": case "payment_link.cancelled": {
      const link = payload.payment_link?.entity;
      return link ? { type: "closed", groupRef: link.id, reason: event.endsWith("expired") ? "expired" : "cancelled" } : { type: "invalid" };
    }
    default:
      return { type: "ignored", event };
  }
}
