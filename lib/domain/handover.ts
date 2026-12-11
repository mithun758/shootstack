import { IST } from "./time";

// ───────────────────────── Guided photos ─────────────────────────

export const SHOT_LABEL = { front: "Front", back: "Back", mount: "Mount", screen: "Screen or display", side: "Side" } as const;
export type ShotKey = keyof typeof SHOT_LABEL;

export const SHOT_HELP: Record<ShotKey, string> = {
  front: "The front of the item, filling the outline.",
  back: "The back, including any ports or labels.",
  mount: "The mount or connector end, close up.",
  screen: "The screen or display, switched on if it has one.",
  side: "One side, showing any marks along the body.",
};

const SHOTS_BY_CATEGORY: Record<string, ShotKey[]> = {
  CAMERA: ["front", "back", "mount", "screen"],
  LENS: ["front", "back", "mount", "side"],
  LIGHTING: ["front", "back", "mount", "side"],
  GIMBAL: ["front", "back", "mount", "screen"],
  AUDIO: ["front", "back", "mount", "side"],
};

/** Four guided photos per item, the same four every time so before and after line up. */
export const requiredShots = (category: string): ShotKey[] => SHOTS_BY_CATEGORY[category] ?? ["front", "back", "mount", "side"];
export const MAX_PHOTOS_PER_HANDOVER = 8;

// ───────────────────────── Checklist and condition ─────────────────────────

export type ChecklistValue = "present" | "missing";
export type Checklist = Record<string, ChecklistValue | undefined>;
export type Condition = "OK" | "DAMAGED";

export function checklistState(components: string[], checklist: Checklist) {
  const unchecked = components.filter((c) => checklist[c] !== "present" && checklist[c] !== "missing");
  const missing = components.filter((c) => checklist[c] === "missing");
  return { unchecked, missing, complete: unchecked.length === 0 };
}

export type HandoverCheck = { ok: true } | { ok: false; errors: Partial<Record<"checklist" | "photos" | "condition" | "notes", string>> };

/**
 * Nothing completes until every component is accounted for (ticked, or reported missing), the four
 * guided photos are in, and the condition is stated. A missing component always means DAMAGED.
 */
export function validateHandover(i: { components: string[]; checklist: Checklist; category: string; shotsProvided: string[]; condition: Condition; notes: string }): HandoverCheck {
  const errors: Partial<Record<"checklist" | "photos" | "condition" | "notes", string>> = {};
  const c = checklistState(i.components, i.checklist);
  if (!c.complete) errors.checklist = `Tick every component, or report it missing. Still to check: ${c.unchecked.join(", ")}.`;
  const needed = requiredShots(i.category).filter((s) => !i.shotsProvided.includes(s));
  if (needed.length) errors.photos = `Add a photo for: ${needed.map((s) => SHOT_LABEL[s].toLowerCase()).join(", ")}.`;
  if (c.missing.length > 0 && i.condition !== "DAMAGED") errors.condition = "A missing component means this item needs to be marked as damaged.";
  if (i.condition === "DAMAGED" && i.notes.trim().length < 5) errors.notes = c.missing.length ? `Say what is missing: ${c.missing.join(", ")}.` : "Describe what you see so the house can follow up.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true };
}

// ───────────────────────── Scan validation ─────────────────────────

export type Phase = "PICKUP" | "RETURN";
export type ScanCode =
  | "OK" | "UNKNOWN_LABEL" | "OTHER_HOUSE_ITEM" | "OTHER_HOUSE_BOOKING" | "NOT_FUNDED" | "NOT_ACTIVE" | "ALREADY_PICKED_UP" | "ALREADY_RETURNED" | "NOT_PICKED_UP"
  | "WRONG_DATE_EARLY" | "WRONG_DATE_LATE" | "BOOKED_FOR_SOMEONE_ELSE" | "NOT_IN_BOOKING" | "LINE_NOT_APPROVED" | "ALREADY_HANDED_OVER" | "NEVER_HANDED_OVER" | "UNDER_REPAIR";

export type ScanResult = { ok: true } | { ok: false; code: Exclude<ScanCode, "OK">; message: string };

export interface ScanContext {
  now: Date;
  staffHouseId: string;
  booking: { status: string; houseId: string; pickupAt: Date | null; renterName: string };
  /** null when the scanned code matches no item */
  item: { name: string; houseId: string; status: string } | null;
  /** this item's line in the booking being handled */
  line: { lineStatus: string; handedOver: boolean; returned: boolean } | null;
  /** another live booking of this item, so staff are told whose it is */
  elsewhere?: { renterName: string; pickupAt: Date | null } | null;
}

const no = (code: Exclude<ScanCode, "OK">, message: string): ScanResult => ({ ok: false, code, message });

/**
 * Every refusal names the problem and, where it helps, whose item it is or when it is due.
 * Never a bare "Invalid", and never blaming the person at the counter.
 */
export function evaluateScan(phase: Phase, c: ScanContext): ScanResult {
  const { booking: b, item, line } = c;
  const renter = b.renterName;
  if (b.houseId !== c.staffHouseId) return no("OTHER_HOUSE_BOOKING", "This booking is with another rental house.");

  if (phase === "PICKUP") {
    if (b.status === "APPROVED") return no("NOT_FUNDED", `This booking is not paid yet. ${renter} needs to finish payment before pickup.`);
    if (["PICKED_UP", "RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"].includes(b.status)) return no("ALREADY_PICKED_UP", "This booking has already been picked up.");
    if (b.status !== "FUNDED") return no("NOT_ACTIVE", "This booking is not active, so nothing can go out on it.");
    if (b.pickupAt && !IST.isSameDay(c.now, b.pickupAt)) {
      return c.now < b.pickupAt
        ? no("WRONG_DATE_EARLY", `This pickup is on ${IST.format(b.pickupAt).split(",")[0]}, not today.`)
        : no("WRONG_DATE_LATE", `This pickup was for ${IST.format(b.pickupAt).split(",")[0]}. The booking needs the house's attention before anything goes out.`);
    }
  } else {
    if (b.status === "FUNDED") return no("NOT_PICKED_UP", "This booking has not been picked up yet.");
    if (["RETURNED_PENDING_INSPECTION", "INSPECTED", "SETTLED"].includes(b.status)) return no("ALREADY_RETURNED", "This booking has already been returned.");
    if (b.status !== "PICKED_UP") return no("NOT_ACTIVE", "This booking is not out on a shoot.");
  }

  if (!item) return no("UNKNOWN_LABEL", "We do not recognise that label. Check it is a ShootStack QR label and try again.");
  if (item.houseId !== c.staffHouseId) return no("OTHER_HOUSE_ITEM", "That item belongs to another rental house.");
  if (!line) {
    return c.elsewhere
      ? no("BOOKED_FOR_SOMEONE_ELSE", `This item is booked for ${c.elsewhere.renterName}${c.elsewhere.pickupAt ? ` on ${IST.format(c.elsewhere.pickupAt).split(",")[0]}` : ""}, not ${renter}.`)
      : no("NOT_IN_BOOKING", `${item.name} is not part of ${renter}'s booking.`);
  }
  if (line.lineStatus !== "APPROVED") return no("LINE_NOT_APPROVED", `The house did not approve ${item.name} for ${renter}'s booking.`);

  if (phase === "PICKUP") {
    if (line.handedOver) return no("ALREADY_HANDED_OVER", `${item.name} has already been handed over.`);
    if (item.status === "UNDER_REPAIR") return no("UNDER_REPAIR", `${item.name} is marked under repair, so it cannot go out.`);
  } else {
    if (!line.handedOver) return no("NEVER_HANDED_OVER", `${item.name} was never handed over to ${renter}.`);
    if (line.returned) return no("ALREADY_RETURNED", `${item.name} has already been returned.`);
  }
  return { ok: true };
}
