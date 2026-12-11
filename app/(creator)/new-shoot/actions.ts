"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { createBrief } from "@/lib/db/creators";
import { briefSchema } from "@/lib/validation/creator";

export type BriefState = { ok: false; errors: Record<string, string>; message?: string } | null;

export async function createBriefAction(_prev: BriefState, formData: FormData): Promise<BriefState> {
  const user = await requireRole("CREATOR");
  const parsed = briefSchema.safeParse({ shootType: formData.get("shootType") ?? undefined, notes: formData.get("notes") ?? undefined });
  if (!parsed.success) return { ok: false, errors: { shootType: parsed.error.issues[0]?.message ?? "Check this field" } };
  const file = formData.get("brief");
  const r = await createBrief(user, parsed.data, file instanceof File ? file : null);
  if (!r.ok) return { ok: false, errors: {}, message: r.message };
  redirect(`/shoots/${r.briefId}`);
}
