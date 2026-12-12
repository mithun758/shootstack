"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { requestBooking, updateKit } from "@/lib/db/bookings";
import { FUNDING_MODES } from "@/lib/validation/creator";
import { decideSuggestion, mergeBriefSuggestions, rebuildForRequirements } from "@/lib/db/requirements-kit";
import { parseEntered } from "@/lib/validation/requirements";
import { confirmPickupSlot, decideSubstitution as decideSubstitutionJob } from "@/lib/db/jobs";

const uuid = z.string().uuid();

export async function updateKitAction(bookingId: string, itemIds: string[]) {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: uuid, itemIds: z.array(uuid).max(40) }).safeParse({ bookingId, itemIds });
  if (!input.success) return { ok: false as const, message: "Something is off with that kit. Refresh and try again." };
  const r = await updateKit(user, input.data.bookingId, input.data.itemIds);
  revalidatePath("/shoots/[id]", "page");
  return r;
}

export async function requestBookingAction(args: { bookingId: string; pickupKey: string; returnKey: string; fundingMode: string }) {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: uuid, pickupKey: z.string(), returnKey: z.string(), fundingMode: z.enum(FUNDING_MODES, { message: "Choose how this shoot is funded" }) }).safeParse(args);
  if (!input.success) return { ok: false as const, message: input.error.issues[0]?.message ?? "Check your dates and funding choice." };
  const r = await requestBooking(user, input.data);
  revalidatePath("/shoots/[id]", "page");
  revalidatePath("/shoots");
  return r;
}

const GROUP_KEYS = {
  shootType: ["shootType"], dates: ["dates"], days: ["days"], city: ["city", "setting"], items: ["items", "itemsText"],
  budget: ["budgetPaise"], crew: ["crew"], deliverables: ["deliverableKind", "resolution"],
} as const;

/** "Change" on one requirement: that field becomes ENTERED, the kit is built again, and the total follows. */
export async function updateRequirementAction(briefId: string, group: keyof typeof GROUP_KEYS, formData: FormData) {
  const user = await requireRole("CREATOR");
  const input = z.object({ briefId: uuid, group: z.enum(Object.keys(GROUP_KEYS) as [keyof typeof GROUP_KEYS, ...(keyof typeof GROUP_KEYS)[]]) }).safeParse({ briefId, group });
  if (!input.success) return { ok: false as const, message: "Something is off with that change." };
  const parsed = parseEntered(formData);
  if (!parsed.ok) return { ok: false as const, message: parsed.message };
  const patch: Record<string, unknown> = {};
  for (const k of GROUP_KEYS[input.data.group]) patch[k] = (parsed.entered as Record<string, unknown>)[k] ?? null;
  const r = await rebuildForRequirements(user, input.data.briefId, patch);
  revalidatePath("/shoots/[id]", "page");
  return r;
}

export async function decideSuggestionAction(bookingId: string, itemId: string, accept: boolean) {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: uuid, itemId: uuid }).safeParse({ bookingId, itemId });
  if (!input.success) return { ok: false as const, message: "Something is off with that." };
  const r = await decideSuggestion(user, input.data.bookingId, input.data.itemId, accept);
  revalidatePath("/shoots/[id]", "page");
  return r;
}

/** A brief added to a kit that was started from the rack: its suggestions join the kit as rows to accept or dismiss. */
export async function addBriefAction(bookingId: string, text: string) {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: uuid, text: z.string().trim().min(20, "Paste a little more of the brief.").max(8000) }).safeParse({ bookingId, text });
  if (!input.success) return { ok: false as const, message: input.error.issues[0]?.message ?? "Something is off with that brief." };
  const r = await mergeBriefSuggestions(user, input.data.bookingId, input.data.text);
  revalidatePath("/shoots/[id]", "page");
  return r;
}

/** The customer answers a change the house approved: accept it, or decline it (which alerts the house). */
export async function answerSubstitutionAction(id: string, accept: boolean) {
  const user = await requireRole("CREATOR");
  const i = uuid.safeParse(id);
  if (!i.success) return { ok: false as const, message: "Something is off with that." };
  const r = await decideSubstitutionJob(user, i.data, accept ? "ACCEPT" : "DECLINE");
  revalidatePath("/shoots/[id]", "page");
  return r;
}

/** The customer picks a 15-minute pickup slot for a packed order and gets their pickup code. */
export async function confirmPickupSlotAction(bookingId: string, slotIso: string) {
  const user = await requireRole("CREATOR");
  const i = z.object({ bookingId: uuid, slotIso: z.string().max(40) }).safeParse({ bookingId, slotIso });
  if (!i.success) return { ok: false as const, message: "Something is off with that slot." };
  const r = await confirmPickupSlot(user, i.data.bookingId, i.data.slotIso);
  revalidatePath("/shoots/[id]", "page");
  return r;
}
