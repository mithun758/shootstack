"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { respondToConcern } from "@/lib/db/inspections";

export async function respondToConcernAction(bookingId: string, response: { text: string; photoPaths: string[] }) {
  const user = await requireRole("CREATOR");
  const input = z.object({ bookingId: z.string().uuid(), text: z.string().max(1200), photoPaths: z.array(z.string().max(300)).max(4) }).safeParse({ bookingId, ...response });
  if (!input.success) return { ok: false as const, message: "Check your response and photos, then try again." };
  const r = await respondToConcern(user, input.data.bookingId, { text: input.data.text, photoPaths: input.data.photoPaths });
  revalidatePath("/shoots/[id]", "page");
  return r;
}
