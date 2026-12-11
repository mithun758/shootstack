import { formatInr, type Paise } from "./money";

export interface ConcernLine { itemId: string; description: string; amountPaise: Paise; evidencePaths: string[] }
export type Check = { ok: true } | { ok: false; message: string };

export const MAX_EVIDENCE_PER_LINE = 8;
export const MAX_RESPONSE_PHOTOS = 4;

/**
 * An itemised deduction. Every line is for an item whose return was marked damaged, has a reason and
 * at least one piece of evidence, and the total can never be more than the deposit held.
 */
export function validateConcern(lines: ConcernLine[], o: { heldPaise: Paise; damagedItemIds: string[] }): Check {
  if (lines.length === 0) return { ok: false, message: "Add at least one item to the concern." };
  const seen = new Set<string>();
  for (const l of lines) {
    if (!o.damagedItemIds.includes(l.itemId)) return { ok: false, message: "A concern can only be raised for an item that was returned damaged." };
    if (seen.has(l.itemId)) return { ok: false, message: "Each item can appear once. Combine its deductions into one line." };
    seen.add(l.itemId);
    if (l.description.trim().length < 5) return { ok: false, message: "Describe what you found, so the creator can see what the amount is for." };
    if (l.description.trim().length > 500) return { ok: false, message: "Keep each description under 500 characters." };
    if (!Number.isInteger(l.amountPaise) || l.amountPaise <= 0) return { ok: false, message: "Enter an amount more than ₹0 for each item." };
    if (l.evidencePaths.length === 0) return { ok: false, message: "Attach at least one photo as evidence for each item." };
    if (l.evidencePaths.length > MAX_EVIDENCE_PER_LINE) return { ok: false, message: `Attach up to ${MAX_EVIDENCE_PER_LINE} photos per item.` };
  }
  const total = totalPaise(lines);
  if (total > o.heldPaise) return { ok: false, message: `The deductions come to ${formatInr(total)}, which is more than the deposit held (${formatInr(o.heldPaise)}).` };
  return { ok: true };
}

export const totalPaise = (lines: { amountPaise: Paise }[]): Paise => lines.reduce((s, l) => s + l.amountPaise, 0);

/** At settlement the admin may take less than they raised, never more, and never for an item that was not raised. */
export function validateSettlement(original: ConcernLine[], finals: { itemId: string; amountPaise: Paise }[]): Check & { totalPaise?: Paise } {
  if (finals.length !== original.length) return { ok: false, message: "Settle every item on the concern." };
  for (const f of finals) {
    const o = original.find((l) => l.itemId === f.itemId);
    if (!o) return { ok: false, message: "That item is not on this concern." };
    if (!Number.isInteger(f.amountPaise) || f.amountPaise < 0) return { ok: false, message: "Amounts must be whole rupees of zero or more." };
    if (f.amountPaise > o.amountPaise) return { ok: false, message: `You cannot take more than you raised (${formatInr(o.amountPaise)}).` };
  }
  return { ok: true, totalPaise: totalPaise(finals) };
}

/** The creator answers once, with words and up to four photos. */
export function validateResponse(r: { text: string; photoPaths: string[] }): Check {
  if (r.text.trim().length < 5) return { ok: false, message: "Tell us your side in a sentence or two." };
  if (r.text.trim().length > 1000) return { ok: false, message: "Keep your response under 1,000 characters." };
  if (r.photoPaths.length > MAX_RESPONSE_PHOTOS) return { ok: false, message: `Add up to ${MAX_RESPONSE_PHOTOS} photos.` };
  return { ok: true };
}

export type ConcernStatus = "OPEN" | "CREATOR_RESPONDED" | "SETTLED";
export const canRespond = (status: ConcernStatus): boolean => status === "OPEN";
export const canSettle = (status: ConcernStatus): boolean => status !== "SETTLED";
