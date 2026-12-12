import { formatInr } from "./money";
import { IST } from "./time";

export type NotificationType =
  | "NEW_REQUEST" | "REQUEST_SENT" | "KIT_READY" | "KYC_ACTIVE" | "KYC_REJECTED"
  | "BOOKING_APPROVED" | "BOOKING_REJECTED" | "BOOKING_CANCELLED" | "PAYMENT_RECEIVED" | "BOOKING_FUNDED"
  | "PICKUP_REMINDER" | "PICKED_UP" | "RETURNED"
  | "OVERDUE_REMINDER" | "OVERDUE_ALERT" | "NEXT_BOOKING_AT_RISK"
  | "CONCERN_RAISED" | "CONCERN_RESPONDED" | "CONCERN_SETTLED" | "DEPOSIT_RELEASED" | "REFUND_PENDING"
  | "KYC_SUBMITTED" | "ISSUE_REPORTED" | "ISSUE_RECORDED" | "ITEM_UNAVAILABLE" | "ORDER_PARTLY_APPROVED"
  | "PACKING_PROGRESS" | "ORDER_READY" | "SUBSTITUTION_FOR_APPROVAL" | "SUBSTITUTION_OFFER" | "SUBSTITUTION_DECLINED" | "SUBSTITUTION_ACCEPTED" | "JOB_PROBLEM" | "HANDOVER_PROGRESS" | "RETURN_PROGRESS" | "PICKUP_SLOT_CHOSEN";

export type Tone = "info" | "success" | "warning" | "alert";
export interface Rendered { title: string; body: string; href: string; tone: Tone }
export type Payload = Record<string, unknown>;

const s = (v: unknown, fallback = ""): string => (typeof v === "string" && v ? v : fallback);
const n = (v: unknown): number => (typeof v === "number" ? v : 0);
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const day = (iso: unknown) => (typeof iso === "string" ? IST.format(new Date(iso)).split(",")[0] : "");
const at = (iso: unknown) => (typeof iso === "string" ? IST.format(new Date(iso)) : "");
const items = (xs: string[]) => (xs.length <= 2 ? xs.join(" and ") : `${xs.slice(0, 2).join(", ")} and ${xs.length - 2} more`);

/**
 * Words for every notification, in one place so the tone stays the same everywhere.
 * Short, calm, UK English. Says what happened and what is next, and never assigns blame.
 */
export function render(type: NotificationType, p: Payload): Rendered {
  const code = s(p.code);
  const house = s(p.houseName, "the house");
  const href = s(p.href, "/");
  switch (type) {
    case "NEW_REQUEST":
      return { title: "New booking request", body: `${s(p.renter, "A creator")} asked for ${n(p.items)} ${n(p.items) === 1 ? "item" : "items"} from ${day(p.pickupAt)}.`, href: s(p.href, "/inbox"), tone: "info" };
    case "REQUEST_SENT":
      return { title: "Request sent", body: `${house} will review it and let you know.`, href, tone: "info" };
    case "KIT_READY":
      return { title: "Your kit is ready", body: `We have put a kit together from ${house}. Review it and choose your dates.`, href, tone: "success" };
    case "KYC_ACTIVE":
      return { title: "You are verified", body: "Your ID has been checked. You can start booking gear.", href: s(p.href, "/shoots"), tone: "success" };
    case "KYC_REJECTED":
      return { title: "We could not verify your account", body: s(p.reason) ? `${s(p.reason)} You can upload your ID again.` : "Upload your ID again, or contact us and we will help sort it out.", href: s(p.href, "/shoots"), tone: "warning" };
    case "BOOKING_APPROVED":
      return p.partial
        ? { title: "Part of your request is approved", body: `${house} approved some items with a quote of ${formatInr(n(p.quotePaise))}. Your dates are held.`, href, tone: "success" }
        : { title: "Request approved", body: `${house} approved ${code}. Your dates are held. Payment is the next step.`, href, tone: "success" };
    case "BOOKING_REJECTED":
      return { title: "Request not approved", body: `${house} could not take ${code}${s(p.reason) ? `: ${s(p.reason)}` : "."}`, href, tone: "warning" };
    case "BOOKING_CANCELLED":
      return { title: "Booking cancelled", body: `${code} was cancelled.`, href, tone: "info" };
    case "PAYMENT_RECEIVED":
      return { title: s(p.kind) === "DEPOSIT" ? "Deposit received" : "Rental payment received", body: `${formatInr(n(p.amountPaise))} received for ${code}${s(p.payer) === "AGENCY" ? " from the agency" : ""}.`, href, tone: "success" };
    case "BOOKING_FUNDED":
      return { title: "Booking confirmed", body: `${code} is fully paid. Pickup is ${at(p.pickupAt)} at ${s(p.pickupLocation, house)}.`, href, tone: "success" };
    case "PICKUP_REMINDER":
      return { title: s(p.when) === "today" ? "Pickup today" : "Pickup tomorrow", body: `${code} is ready from ${at(p.pickupAt)} at ${s(p.pickupLocation, house)}.`, href, tone: "info" };
    case "PICKED_UP":
      return { title: "Gear picked up", body: `${code} is out on a shoot. It is due back ${at(p.returnAt)}.`, href, tone: "info" };
    case "RETURNED":
      return { title: s(p.audience) === "house" ? "Gear is back and ready to inspect" : "Gear is back", body: s(p.audience) === "house" ? `${code} has been scanned in. Check it and release the deposit.` : `${house} is checking ${code}. Your deposit comes back as soon as that is done.`, href, tone: "info" };
    case "OVERDUE_REMINDER": {
      const stage = n(p.stage);
      const fee = n(p.lateFeePaise);
      const what = items(list(p.items));
      return { title: stage === 0 ? "Return due now" : stage === 1 ? "Return is 2 hours past due" : "Return is a day past due", body: `${code}${what ? ` (${what})` : ""} is past its return time. Please bring it back to ${house} as soon as you can.${fee > 0 ? ` Late fee so far: ${formatInr(fee)}.` : ""}`, href, tone: stage === 0 ? "warning" : "alert" };
    }
    case "OVERDUE_ALERT":
      return { title: "Booking is overdue", body: `${s(p.renter, "A renter")} has not returned ${items(list(p.outstanding)) || code} yet.`, href: s(p.href, "/concerns"), tone: "alert" };
    case "NEXT_BOOKING_AT_RISK":
      return { title: "Next booking at risk", body: `${s(p.itemName, "An item")} is still out, and ${s(p.nextCode, "its next booking")} starts ${at(p.nextStart)}.`, href: s(p.href, "/calendar"), tone: "alert" };
    case "CONCERN_RAISED":
      return { title: "Concern raised", body: `${house} raised a concern on ${items(list(p.items)) || code} for ${formatInr(n(p.totalPaise))}. You can respond once.`, href, tone: "warning" };
    case "CONCERN_RESPONDED":
      return { title: "Creator responded", body: `The creator replied to the concern on ${code}. You can settle it now.`, href: s(p.href, "/concerns"), tone: "info" };
    case "CONCERN_SETTLED":
      return { title: "Concern settled", body: `${formatInr(n(p.deductedPaise))} was taken for ${code}. ${formatInr(n(p.refundPaise))} of your deposit is on its way back.`, href, tone: "info" };
    case "DEPOSIT_RELEASED":
      return { title: n(p.deductedPaise) > 0 ? "Deposit settled" : "Deposit released", body: n(p.deductedPaise) > 0 ? `${formatInr(n(p.refundedPaise))} has been returned for ${code}.` : `Your full deposit of ${formatInr(n(p.refundedPaise))} has been returned for ${code}.`, href, tone: "success" };
    case "KYC_SUBMITTED":
      return { title: "New renter to verify", body: `${s(p.renter, "A renter")} signed up and is waiting for their ID to be checked.`, href: s(p.href, "/renters"), tone: "info" };
    case "ISSUE_REPORTED":
      return { title: "Issue reported on gear in use", body: `${s(p.renter, "A renter")} reported a problem with ${s(p.itemName, "an item")} on ${code}: ${s(p.text)}`, href: s(p.href, "/concerns"), tone: "alert" };
    case "ISSUE_RECORDED":
      return { title: "We have your report", body: `Your note about ${s(p.itemName, "the item")} on ${code} is recorded${s(p.at) ? ` (${at(p.at)})` : ""}. ${house} can see it.`, href, tone: "info" };
    case "ITEM_UNAVAILABLE":
      return { title: "An item in your kit is unavailable", body: `${s(p.itemName, "An item")} is not available right now. Swap it for something similar before you order.`, href, tone: "warning" };
    case "ORDER_PARTLY_APPROVED":
      return { title: "Some items need swapping", body: `${house} approved part of ${code}. Swap the rest for alternatives, or leave them out.`, href, tone: "warning" };
    case "PACKING_PROGRESS":
      return { title: n(p.done) >= n(p.total) ? "Your kit is packed" : `Packing · ${n(p.done)} / ${n(p.total)}`, body: `${s(p.itemName, "An item")} is packed for ${code}.`, href, tone: "info" };
    case "ORDER_READY":
      return { title: "Your kit is packed and ready", body: `${items(list(p.items))} ${list(p.items).length === 1 ? "is" : "are"} ready at ${s(p.pickupLocation, house)}. Choose a pickup slot to finish.`, href, tone: "success" };
    case "SUBSTITUTION_FOR_APPROVAL":
      return { title: "Substitution to approve", body: `${s(p.fromName, "An item")} on ${code} could not be picked. The warehouse offers ${s(p.toName, "another item")}.`, href: s(p.href, "/warehouse-desk"), tone: "warning" };
    case "SUBSTITUTION_OFFER":
      return { title: "One item changed", body: `${s(p.fromName, "An item")} → ${s(p.toName, "another item")}. Price ${n(p.priceDiffPaise) >= 0 ? "+" : "−"}${formatInr(Math.abs(n(p.priceDiffPaise)))}, deposit ${n(p.depositDiffPaise) >= 0 ? "+" : "−"}${formatInr(Math.abs(n(p.depositDiffPaise)))}. Accept or decline.`, href, tone: "warning" };
    case "SUBSTITUTION_DECLINED":
      return { title: "Substitution declined", body: `${s(p.renter, "The customer")} declined ${s(p.toName, "the change")} on ${code}. The item needs another answer.`, href: s(p.href, "/warehouse-desk"), tone: "alert" };
    case "SUBSTITUTION_ACCEPTED":
      return { title: "Substitution accepted", body: `${s(p.renter, "The customer")} accepted ${s(p.toName, "the change")} on ${code}. Picking can carry on.`, href: s(p.href, "/warehouse-desk"), tone: "success" };
    case "JOB_PROBLEM":
      return { title: "Warehouse problem", body: `${s(p.text, "A problem was reported")} on ${code}${s(p.itemName) ? ` (${s(p.itemName)})` : ""}. The job is blocked until you look.`, href: s(p.href, "/warehouse-desk"), tone: "alert" };
    case "HANDOVER_PROGRESS":
      return { title: `Handed over · ${n(p.done)} / ${n(p.total)}`, body: `${s(p.itemName, "An item")} is out on ${code}.`, href, tone: "info" };
    case "RETURN_PROGRESS":
      return { title: `Returned · ${n(p.done)} / ${n(p.total)}`, body: `${s(p.itemName, "An item")} is back from ${code}.`, href, tone: "info" };
    case "PICKUP_SLOT_CHOSEN":
      return { title: "Pickup slot chosen", body: `${s(p.renter, "The customer")} will collect ${code} at ${at(p.slot)}.`, href: s(p.href, "/today"), tone: "info" };
    case "REFUND_PENDING":
      return { title: "A refund is waiting", body: `The refund of ${formatInr(n(p.amountPaise))} for ${code} has not gone through yet. Retry it from Returns.`, href: s(p.href, "/concerns"), tone: "warning" };
  }
}

/** One line for WhatsApp, where there is no layout: the title, the body, and where to go. */
export const whatsappText = (r: Rendered, origin: string): string => `${r.title}\n${r.body}${r.href ? `\n${origin}${r.href}` : ""}`;
