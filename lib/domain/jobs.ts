import { IST, istDayStart } from "./time";

export type JobType = "PICK" | "HANDOVER" | "RETURN" | "INSPECTION" | "INTAKE";
export type JobStatus = "WAITING" | "OPEN" | "CLAIMED" | "IN_PROGRESS" | "BLOCKED" | "DONE";
export const JOB_LABEL: Record<JobType, string> = { PICK: "Pick", HANDOVER: "Handover", RETURN: "Return", INSPECTION: "Inspection", INTAKE: "Intake" };

// ───────────────────────── Sections ─────────────────────────
export type Section = "NOW" | "NEXT" | "LATER" | "DONE";
export const SECTION_ORDER: Section[] = ["NOW", "NEXT", "LATER", "DONE"];

/** NOW: due within the hour (or already late). NEXT: later today. LATER: another day. DONE: finished today. */
export function sectionOf(j: { status: JobStatus; dueAt: Date; doneAt: Date | null }, now: Date): Section {
  if (j.status === "DONE") return "DONE";
  if (j.dueAt.getTime() - now.getTime() <= 60 * 60_000) return "NOW";
  return IST.isSameDay(j.dueAt, now) ? "NEXT" : "LATER";
}

// ───────────────────────── Before you scan ─────────────────────────
/**
 * What scanning will do, in plain words, before it does it. "WHEN YOU SCAN" on the job brief.
 * Names the customer and the real count so the person at the shelf knows what each scan sets off.
 */
export function whenYouScan(type: JobType, c: { renter: string; count: number }): string[] {
  const first = c.renter.split(" ")[0] || c.renter;
  switch (type) {
    case "PICK": return [
      "Each item is marked picked and reserved to this order.",
      `${first} is notified as each item is packed.`,
      `When all ${c.count} are scanned, the order becomes READY and ${first} is asked to confirm a pickup slot.`,
    ];
    case "HANDOVER": return [
      "Each item is checked against its components and photographed at the counter.",
      `${first} sees each item tick as it goes out.`,
      `When all ${c.count} are handed over, the rental starts and ${first} is asked to confirm receipt on their phone.`,
    ];
    case "RETURN": return [
      "Each item is checked against what went out and marked back.",
      `${first} sees "Returned · n / ${c.count}" as you go.`,
      `When all ${c.count} are back, the order moves to inspection.`,
    ];
    case "INSPECTION": return [
      "You compare each item with its pickup photos and record its condition.",
      "Any damage is written to the item's passport.",
      `When you finish, the house decides the deposit and ${first} is told the outcome.`,
    ];
    case "INTAKE": return [
      "Scanning the label confirms the item is on the shelf in its bin.",
      "The item becomes available to book.",
    ];
  }
}

// ───────────────────────── Picking ─────────────────────────
export type PickCode = "UNKNOWN_LABEL" | "OTHER_HOUSE_ITEM" | "JOB_BLOCKED" | "ALREADY_SCANNED" | "UNDER_REPAIR" | "WRONG_ORDER" | "NOT_IN_ORDER" | "SUBSTITUTE_WAITING" | "ORDER_CLOSED";
export type PickResult =
  | { ok: true; lineId: string }
  | { ok: false; code: PickCode; message: string; /** Same model, free, unpicked line: may swap in place. */ sameModelLineId?: string; /** Another model: a proposal to the house is possible. */ canPropose?: boolean };

export interface PickContext {
  jobStatus: string; orderStatus: string; staffHouseId: string; orderCode: string; renter: string;
  item: { id: string; name: string; status: string; houseId: string; modelKey: string | null } | null;
  lines: { id: string; itemId: string; name: string; modelKey: string | null; picked: boolean; substitutionOpen: boolean }[];
  elsewhere: { code: string; pickupAt: Date | null } | null;
}

const day = (d: Date) => IST.format(d).split(",")[0].split(" ").slice(0, 2).join(" ");

/** Every refusal says what is wrong and what to do next: whose item it is, when, or that it is already done. */
export function evaluatePickScan(c: PickContext): PickResult {
  const no = (code: PickCode, message: string, extra: Partial<Extract<PickResult, { ok: false }>> = {}): PickResult => ({ ok: false, code, message, ...extra });
  if (c.jobStatus === "BLOCKED") return no("JOB_BLOCKED", "This job is blocked until the house looks at the problem you reported.");
  if (c.jobStatus === "DONE" || c.orderStatus !== "FUNDED") return no("ORDER_CLOSED", "This order is no longer being picked.");
  const it = c.item;
  if (!it) return no("UNKNOWN_LABEL", "Not in the system. Check it is a ShootStack label, or type its code.");
  if (it.houseId !== c.staffHouseId) return no("OTHER_HOUSE_ITEM", "That item belongs to another rental house.");
  const line = c.lines.find((l) => l.itemId === it.id);
  if (line) {
    if (line.picked) return no("ALREADY_SCANNED", `${it.name} is already scanned for this order.`);
    if (it.status === "UNDER_REPAIR") return no("UNDER_REPAIR", `${it.name} is marked under repair, so it cannot go out.`, { canPropose: true, ...sameModel(c, it) });
    if (line.substitutionOpen) return no("SUBSTITUTE_WAITING", `${it.name} has a change waiting for approval. Wait for the house and the customer.`);
    return { ok: true, lineId: line.id };
  }
  if (c.elsewhere) return no("WRONG_ORDER", `BELONGS TO ${c.elsewhere.code}${c.elsewhere.pickupAt ? ` · PICKUP ${day(c.elsewhere.pickupAt).toUpperCase()}` : ""}`);
  if (it.status === "UNDER_REPAIR") return no("UNDER_REPAIR", `${it.name} is marked under repair, so it cannot go out.`);
  // A unit nobody has booked: if it is the same model as a line still to pick, it can stand in for it.
  const sm = sameModel(c, it);
  return no("NOT_IN_ORDER", `${it.name} is not part of ${c.renter}'s order ${c.orderCode}.`, { ...sm, canPropose: true });
}
function sameModel(c: PickContext, it: { modelKey: string | null }) {
  const l = it.modelKey ? c.lines.find((x) => !x.picked && x.modelKey === it.modelKey && !x.substitutionOpen) : undefined;
  return l ? { sameModelLineId: l.id } : {};
}

// ───────────────────────── Substitutions ─────────────────────────
/** What the customer pays and holds differently. Negative means they pay less. */
export function substitutionDiff(from: { dayRatePaise: number; depositPaise: number }, to: { dayRatePaise: number; depositPaise: number }, days: number) {
  return { priceDiffPaise: (to.dayRatePaise - from.dayRatePaise) * days, depositDiffPaise: to.depositPaise - from.depositPaise };
}
const NEXT: Record<string, string[]> = { PROPOSED: ["APPROVED", "DECLINED", "CANCELLED"], APPROVED: ["ACCEPTED", "DECLINED", "CANCELLED"], ACCEPTED: [], DECLINED: [], CANCELLED: [] };
export const canMoveSubstitution = (from: string, to: string) => (NEXT[from] ?? []).includes(to);

// ───────────────────────── Pickup slots and the handover rule ─────────────────────────
export const SLOT_MINUTES = 15;
export const SLOT_CAPACITY = 3;
/** Minutes after midnight in India (UTC+5:30 all year). */
const minutesIst = (d: Date) => Math.floor((((d.getTime() + 330 * 60_000) % 86_400_000) + 86_400_000) % 86_400_000 / 60_000);

/**
 * Fifteen-minute slots on one day, from opening to closing (the last slot starts 15 minutes before closing).
 * A slot already past, or one with `capacity` people booked, is left out. `dayKey` is an IST yyyy-MM-dd.
 */
export function pickupSlots(a: { dayKey: string; opensAt: number; closesAt: number; now: Date; taken: Date[]; capacity?: number }): Date[] {
  const start = istDayStart(a.dayKey).getTime(), cap = a.capacity ?? SLOT_CAPACITY, out: Date[] = [];
  for (let m = a.opensAt; m + SLOT_MINUTES <= a.closesAt; m += SLOT_MINUTES) {
    const at = new Date(start + m * 60_000);
    if (at.getTime() <= a.now.getTime()) continue;
    if (a.taken.filter((t) => t.getTime() === at.getTime()).length >= cap) continue;
    out.push(at);
  }
  return out;
}
export const isOnSlotGrid = (at: Date, opensAt: number, closesAt: number) => { const m = minutesIst(at); return at.getUTCSeconds() === 0 && m >= opensAt && m + SLOT_MINUTES <= closesAt && m % SLOT_MINUTES === 0; };

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newPickupCode = (rand: (n: number) => number) => Array.from({ length: 6 }, () => CODE_ALPHABET[rand(CODE_ALPHABET.length)]).join("");

export type OrderReadiness = { ready: true } | { ready: false; waitingFor: "PICKING" | "SLOT" | "PAYMENT"; label: string };
/**
 * Can the counter hand this order over? Only when it is packed, funded and the customer has chosen a slot. Until then the
 * Handover job reads WAITING FOR CUSTOMER (or, while things are still being picked, WAITING FOR THE PICK).
 */
export function handoverReadiness(b: { status: string; packedAt: Date | null; pickupSlot: Date | null }): OrderReadiness {
  if (b.status !== "FUNDED") return { ready: false, waitingFor: "PAYMENT", label: "WAITING FOR CUSTOMER · PAYMENT" };
  if (!b.packedAt) return { ready: false, waitingFor: "PICKING", label: "WAITING FOR THE PICK" };
  if (!b.pickupSlot) return { ready: false, waitingFor: "SLOT", label: "WAITING FOR CUSTOMER · PICKUP SLOT" };
  return { ready: true };
}
