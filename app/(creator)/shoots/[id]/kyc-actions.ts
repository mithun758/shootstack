"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { resubmitId } from "@/lib/db/creators";
import { reportIssue } from "@/lib/db/issues";
import { rebuildFrom } from "@/lib/db/rebuild";
import { z } from "zod";

/** A rejected renter sends a new ID. */
export async function resubmitIdAction(formData: FormData) {
  const user = await requireRole("CREATOR");
  const file = formData.get("idDocument");
  if (!(file instanceof File) || file.size === 0) return { ok: false as const, message: "Choose a photo or scan of your government ID." };
  const r = await resubmitId(user, file);
  revalidatePath("/shoots", "layout");
  return r;
}

/** A renter tells the house about a problem with gear that is out with them. */
export async function reportIssueAction(input: { bookingId: string; itemId: string; text: string }) {
  const user = await requireRole("CREATOR");
  return reportIssue(user, input);
}

/** Carry on after a house said no: a new draft kit, in the same house, from the same brief. */
export async function rebuildKitAction(bookingId: string, mode: "rebuild" | "swap") {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: z.string().uuid(), mode: z.enum(["rebuild", "swap"]) }).safeParse({ bookingId, mode });
  if (!input.success) return { ok: false as const, message: "Something is off with that request." };
  const r = await rebuildFrom(user, input.data.bookingId, input.data.mode);
  revalidatePath("/shoots");
  return r;
}
