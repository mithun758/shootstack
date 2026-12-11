import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./client";
import { applyTransition, type Result } from "./bookings";
import { getPaymentProvider, webhookSecret } from "@/lib/services/payments";
import { PaymentProviderError } from "@/lib/services/payments/types";
import { signBody, verifySignature } from "@/lib/services/payments/signature";
import { normaliseEvent } from "@/lib/services/payments/webhook-events";
import { amountMatches, creatorOutstanding, fundingProgress, isChargeable, requiredPayments, type FundingMode, type RequiredPayment } from "@/lib/domain/payments";
import { lineRentalPaise, rentalDays } from "@/lib/domain/pricing";
import { notifyAll } from "@/lib/services/notifications";
import type { SessionUser } from "@/lib/auth/session";

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });
const newToken = () => randomBytes(24).toString("base64url"); // 192 bits, not guessable
type Tx = Prisma.TransactionClient;

// ───────────────────────── What a booking owes ─────────────────────────

/** Rental is the approved quote. Deposit is the sum over approved lines only. */
function requiredFor(b: { fundingMode: string | null; quotePaise: number | null; items: { lineStatus: string; depositPaise: number }[] }): RequiredPayment[] {
  return requiredPayments({
    fundingMode: (b.fundingMode ?? "CREATOR") as FundingMode,
    rentalPaise: b.quotePaise ?? 0,
    depositPaise: b.items.filter((l) => l.lineStatus === "APPROVED").reduce((s, l) => s + l.depositPaise, 0),
  });
}

export async function getFundingState(creatorId: string, bookingId: string) {
  const b = await db.booking.findFirst({ where: { id: bookingId, creatorId }, include: { items: true, payments: true, deposit: true } });
  if (!b) return null;
  const required = requiredFor(b);
  const funding = fundingProgress(required, b.payments);
  const link = b.payToken ? b.payments.find((p) => p.kind === "RENTAL" && p.payer === "AGENCY" && p.status === "CREATED") ?? null : null;
  return { booking: b, required, funding, hasAgencyLink: !!b.payToken && !!link, payToken: b.payToken };
}

// ───────────────────────── Agency: payment link ─────────────────────────

async function ensureRentalLink(bookingId: string, origin: string): Promise<{ ok: true; token: string; shortUrl: string; groupRef: string } | { ok: false; message: string }> {
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { items: true, payments: true, creator: { select: { name: true } }, house: { select: { name: true } } } });
  if (!b || b.status !== "APPROVED") return fail("This booking is not open for payment.");
  if (b.fundingMode !== "AGENCY") return fail("This shoot is set up for the creator to pay.");
  const rental = requiredFor(b).find((r) => r.kind === "RENTAL");
  if (!rental) return fail("There is no rental to pay for this booking.");
  if (!isChargeable(rental.amountPaise)) return fail("That amount is too small to charge.");
  if (b.payments.some((p) => p.kind === "RENTAL" && p.status === "PAID")) return fail("The rental has already been paid.");

  const token = b.payToken ?? newToken();
  const open = b.payments.find((p) => p.kind === "RENTAL" && p.status === "CREATED" && p.groupRef && p.shortUrl && p.amountPaise === rental.amountPaise);
  if (open) {
    if (!b.payToken) await db.booking.update({ where: { id: b.id }, data: { payToken: token } });
    return { ok: true, token, shortUrl: open.shortUrl!, groupRef: open.groupRef! };
  }

  const provider = getPaymentProvider();
  let link: { id: string; shortUrl: string };
  try {
    link = await provider.createPaymentLink({
      amountPaise: rental.amountPaise, referenceId: `${b.code}-RENTAL`, description: `Gear rental for ${b.creator.name} from ${b.house.name}`,
      callbackUrl: `${origin}/pay/${token}?paid=1`, notes: { booking: b.code, kind: "RENTAL" },
    });
  } catch (e) {
    return fail(e instanceof PaymentProviderError ? e.message : "We could not create the payment link. Please try again.");
  }

  return db.$transaction(async (tx) => {
    // Someone may have created a link while we were talking to the provider. Keep theirs, drop ours.
    const raced = await tx.payment.findFirst({ where: { bookingId: b.id, kind: "RENTAL", status: "CREATED", groupRef: { not: link.id } } });
    if (raced?.shortUrl && raced.amountPaise === rental.amountPaise) {
      await provider.cancelPaymentLink(link.id).catch(() => {});
      return { ok: true as const, token, shortUrl: raced.shortUrl, groupRef: raced.groupRef! };
    }
    await tx.payment.updateMany({ where: { bookingId: b.id, kind: "RENTAL", status: "CREATED" }, data: { status: "FAILED" } }); // older, expired or wrong-amount links
    await tx.payment.create({ data: { bookingId: b.id, kind: "RENTAL", payer: "AGENCY", provider: provider.name, providerRef: link.id, groupRef: link.id, shortUrl: link.shortUrl, amountPaise: rental.amountPaise } });
    if (!b.payToken) await tx.booking.update({ where: { id: b.id }, data: { payToken: token } });
    await tx.auditLog.create({ data: { actorId: null, action: "payment.link_created", entity: "Booking", entityId: b.id, after: { kind: "RENTAL", amountPaise: rental.amountPaise, provider: provider.name } } });
    return { ok: true as const, token, shortUrl: link.shortUrl, groupRef: link.id };
  });
}

/** The creator sends the shoot to their agency: creates the link and returns the page they will open. */
export async function createAgencyLink(user: SessionUser, bookingId: string, origin: string): Promise<Result<{ url: string }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const owned = await db.booking.findFirst({ where: { id: bookingId, creatorId: user.id }, select: { id: true } });
  if (!owned) return fail("We could not find that booking.");
  const r = await ensureRentalLink(bookingId, origin);
  return r.ok ? { ok: true, url: `${origin}/pay/${r.token}` } : r;
}

export interface PayPage {
  state: "ready" | "paid" | "inactive";
  creatorName: string; handle: string; shootType: string | null; houseName: string; pickupLocation: string;
  pickupAt: Date | null; returnAt: Date | null; days: number | null;
  lines: { id: string; name: string; rentalPaise: number }[];
  adjustmentPaise: number; totalPaise: number;
}

/** Everything the public pay page shows. No phone number, date of birth, ID or payment history. */
export async function getPayPage(token: string): Promise<PayPage | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const b = await db.booking.findUnique({
    where: { payToken: token },
    include: { creator: { select: { name: true, socialHandle: true } }, house: { select: { name: true, pickupLocation: true } }, brief: { select: { shootType: true } }, items: { include: { item: { select: { name: true } } }, orderBy: { item: { name: "asc" } } }, payments: true },
  });
  if (!b) return null;
  const days = b.pickupAt && b.returnAt ? rentalDays(b.pickupAt, b.returnAt) : null;
  const approved = b.items.filter((l) => l.lineStatus === "APPROVED");
  const lines = approved.map((l) => ({ id: l.id, name: l.item.name, rentalPaise: days ? lineRentalPaise(l.dayRatePaise, days) : l.dayRatePaise }));
  const total = b.quotePaise ?? 0;
  const paid = b.payments.some((p) => p.kind === "RENTAL" && p.status === "PAID");
  const open = ["APPROVED", "FUNDED", "PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"].includes(b.status);
  return {
    state: paid ? "paid" : b.status === "APPROVED" ? "ready" : open ? "paid" : "inactive",
    creatorName: b.creator.name, handle: b.creator.socialHandle, shootType: b.brief?.shootType ?? null, houseName: b.house.name, pickupLocation: b.house.pickupLocation,
    pickupAt: b.pickupAt, returnAt: b.returnAt, days, lines, totalPaise: total, adjustmentPaise: total - lines.reduce((s, l) => s + l.rentalPaise, 0),
  };
}

/** The agency pressed "Fund shoot". Returns where to send them. Anyone with the token may do this, and nothing else. */
export async function startAgencyPayment(token: string, origin: string): Promise<Result<{ url: string }>> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return fail("This link is not valid.");
  const b = await db.booking.findUnique({ where: { payToken: token }, select: { id: true, status: true } });
  if (!b) return fail("This link is not valid.");
  if (b.status !== "APPROVED") return fail("This link is no longer active.");
  const r = await ensureRentalLink(b.id, origin);
  return r.ok ? { ok: true, url: r.shortUrl } : r;
}

// ───────────────────────── Creator: checkout ─────────────────────────

export interface Checkout { mode: "razorpay" | "simulated"; keyId: string | null; orderId: string; amountPaise: number; description: string; kinds: string[] }

/** One order for whatever the creator owes right now: the deposit, plus the rental when they are paying it themselves. */
export async function startCreatorPayment(user: SessionUser, bookingId: string): Promise<Result<{ checkout: Checkout }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const b = await db.booking.findFirst({ where: { id: bookingId, creatorId: user.id }, include: { items: true, payments: true } });
  if (!b) return fail("We could not find that booking.");
  if (b.status !== "APPROVED") return fail("This booking is not open for payment.");
  const owed = creatorOutstanding(fundingProgress(requiredFor(b), b.payments));
  if (owed.length === 0) return fail("There is nothing left for you to pay.");
  const total = owed.reduce((s, r) => s + r.amountPaise, 0);
  if (!isChargeable(total)) return fail("That amount is too small to charge.");

  const provider = getPaymentProvider();
  const cfg = provider.checkoutConfig();
  const kinds = owed.map((o) => o.kind);
  const same = (rows: { kind: string; amountPaise: number }[]) => rows.length === owed.length && owed.every((o) => rows.some((r) => r.kind === o.kind && r.amountPaise === o.amountPaise));

  // Reuse an open order for exactly this set of payments.
  const groups = new Map<string, typeof b.payments>();
  for (const p of b.payments) if (p.status === "CREATED" && p.payer === "CREATOR" && p.groupRef) groups.set(p.groupRef, [...(groups.get(p.groupRef) ?? []), p]);
  for (const [ref, rows] of groups) if (same(rows)) return { ok: true, checkout: { ...cfg, orderId: ref, amountPaise: total, description: `Booking ${b.code}`, kinds } };

  let order: { id: string };
  try { order = await provider.createOrder({ amountPaise: total, receipt: b.code, notes: { booking: b.code, kinds: kinds.join("+") } }); }
  catch (e) { return fail(e instanceof PaymentProviderError ? e.message : "We could not start the payment. Please try again."); }

  await db.$transaction(async (tx) => {
    await tx.payment.updateMany({ where: { bookingId: b.id, payer: "CREATOR", status: "CREATED" }, data: { status: "FAILED" } }); // superseded orders
    for (const o of owed) {
      await tx.payment.create({ data: { bookingId: b.id, kind: o.kind, payer: "CREATOR", provider: provider.name, providerRef: `${order.id}:${o.kind}`, groupRef: order.id, amountPaise: o.amountPaise } });
    }
  });
  return { ok: true, checkout: { ...cfg, orderId: order.id, amountPaise: total, description: `Booking ${b.code}`, kinds } };
}

// ───────────────────────── Webhook ─────────────────────────

export interface WebhookOutcome { status: number; body: { ok: boolean; result: string } }
const out = (status: number, result: string): WebhookOutcome => ({ status, body: { ok: status < 400, result } });

/**
 * The only place a payment becomes PAID. Verified against the raw body, idempotent on the provider's event id,
 * and checked against the amount we asked for. A bad signature changes nothing.
 */
export async function handleWebhook(rawBody: string, signature: string | null, eventIdHeader: string | null): Promise<WebhookOutcome> {
  if (!verifySignature(rawBody, signature, webhookSecret())) return out(400, "invalid_signature");
  let json: unknown;
  try { json = JSON.parse(rawBody); } catch { return out(400, "invalid_body"); }
  const event = normaliseEvent(json);
  if (event.type === "invalid") return out(400, "invalid_event");
  const eventId = eventIdHeader?.trim() || `body_${createHash("sha256").update(rawBody).digest("hex")}`;

  return db.$transaction(async (tx) => {
    // Idempotency: the first delivery inserts the id; any repeat inserts nothing and is acknowledged untouched.
    const created = await tx.webhookEvent.createMany({ data: [{ id: eventId, payload: json as Prisma.InputJsonValue }], skipDuplicates: true });
    if (created.count === 0) return out(200, "duplicate");
    if (event.type === "ignored") return out(200, `ignored:${event.event}`);

    const rows = await tx.payment.findMany({ where: { groupRef: event.groupRef } });
    if (rows.length === 0) return out(200, "unknown_reference"); // e.g. the provider's own order behind a payment link

    if (event.type === "closed") {
      await tx.payment.updateMany({ where: { groupRef: event.groupRef, status: "CREATED" }, data: { status: "FAILED" } });
      await tx.auditLog.create({ data: { actorId: null, action: `payment.link_${event.reason}`, entity: "Booking", entityId: rows[0].bookingId, after: { groupRef: event.groupRef } } });
      return out(200, event.reason);
    }

    const waiting = rows.filter((r) => r.status === "CREATED");
    if (waiting.length === 0) return out(200, "already_paid");
    const expected = waiting.reduce((s, r) => s + r.amountPaise, 0);
    if (!amountMatches(expected, event.paidPaise)) {
      // Never accept a different amount quietly. Left unpaid and flagged for ops.
      await tx.auditLog.create({ data: { actorId: null, action: "payment.amount_mismatch", entity: "Booking", entityId: rows[0].bookingId, after: { groupRef: event.groupRef, expectedPaise: expected, paidPaise: event.paidPaise } } });
      return out(200, "amount_mismatch");
    }

    const bookingId = rows[0].bookingId;
    await tx.payment.updateMany({ where: { groupRef: event.groupRef, status: "CREATED" }, data: { status: "PAID", paidAt: new Date(), providerPaymentId: event.providerPaymentId } });
    await tx.auditLog.create({ data: { actorId: null, action: "payment.paid", entity: "Booking", entityId: bookingId, after: { kinds: waiting.map((w) => w.kind), amountPaise: expected, provider: waiting[0].provider } } });
    await settleFunding(tx, bookingId);
    // Tell the creator, and the house, that money arrived. A booking becoming FUNDED sends its own message as well.
    const info = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { code: true, briefId: true, creatorId: true, houseId: true } });
    const admins = await tx.user.findMany({ where: { role: "HOUSE_ADMIN", houseId: info.houseId, status: "ACTIVE" }, select: { id: true } });
    const paidFor = waiting.map((w) => ({ kind: w.kind, amountPaise: w.amountPaise, payer: w.payer }));
    await notifyAll(tx, paidFor.flatMap((p) => [
      { userId: info.creatorId, type: "PAYMENT_RECEIVED" as const, payload: { bookingId, code: info.code, kind: p.kind, amountPaise: p.amountPaise, payer: p.payer ?? "CREATOR", href: info.briefId ? `/shoots/${info.briefId}` : "/shoots" } },
      ...admins.map((a) => ({ userId: a.id, type: "PAYMENT_RECEIVED" as const, payload: { bookingId, code: info.code, kind: p.kind, amountPaise: p.amountPaise, payer: p.payer ?? "CREATOR", href: "/deposits" } })),
    ]));
    return out(200, "paid");
  }, { timeout: 20_000, maxWait: 10_000 });
}

/** After any payment lands: hold the deposit, and move the booking to FUNDED once everything required is paid. */
async function settleFunding(tx: Tx, bookingId: string) {
  const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { items: true, payments: true, deposit: true } });
  const required = requiredFor(b);
  const dep = required.find((r) => r.kind === "DEPOSIT");
  if (dep && !b.deposit && b.payments.some((p) => p.kind === "DEPOSIT" && p.status === "PAID" && p.amountPaise === dep.amountPaise)) {
    await tx.deposit.create({ data: { bookingId, heldPaise: dep.amountPaise, status: "HELD" } });
  }
  if (!fundingProgress(required, b.payments).fullyFunded) return;
  if (b.status === "APPROVED") {
    await applyTransition(tx, b as never, "FUND", { role: "SYSTEM" }, { rentalPaise: required.find((r) => r.kind === "RENTAL")?.amountPaise ?? 0, depositPaise: dep?.amountPaise ?? 0 });
  } else if (b.status !== "FUNDED") {
    // Money arrived for a booking that is no longer open (for example cancelled). A person decides what to do.
    await tx.auditLog.create({ data: { actorId: null, action: "payment.unexpected_state", entity: "Booking", entityId: bookingId, after: { status: b.status } } });
  }
}

// ───────────────────────── Development simulator ─────────────────────────

/** Plays the provider: posts a correctly signed "paid" event to our own webhook, exactly as Razorpay would. */
export async function simulatePayment(groupRef: string, origin: string, opts: { eventId?: string; amountPaise?: number } = {}): Promise<WebhookOutcome> {
  if (getPaymentProvider().name !== "simulated" || process.env.NODE_ENV === "production") throw new Error("The payment simulator is not available here.");
  const rows = await db.payment.findMany({ where: { groupRef, status: "CREATED" } });
  if (rows.length === 0) return out(404, "nothing_to_pay");
  const amount = opts.amountPaise ?? rows.reduce((s, r) => s + r.amountPaise, 0);
  const payId = `sim_pay_${randomUUID().slice(0, 12)}`;
  const isLink = groupRef.startsWith("sim_plink_");
  const body = JSON.stringify(isLink
    ? { event: "payment_link.paid", payload: { payment_link: { entity: { id: groupRef, amount_paid: amount, status: "paid" } }, payment: { entity: { id: payId, amount } } } }
    : { event: "order.paid", payload: { order: { entity: { id: groupRef, amount_paid: amount } }, payment: { entity: { id: payId, order_id: groupRef, amount } } } });
  const res = await fetch(`${origin}/api/webhooks/razorpay`, { method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": signBody(body, webhookSecret()), "x-razorpay-event-id": opts.eventId ?? `evt_sim_${randomUUID()}` }, body });
  const json = (await res.json().catch(() => ({ ok: false, result: "bad_response" }))) as WebhookOutcome["body"];
  return { status: res.status, body: json };
}
