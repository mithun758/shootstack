"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { decideSubstitution, resolveProblem } from "@/lib/db/jobs";

const uuid = z.string().uuid();

export async function resolveProblemAction(jobId: string, note: string) {
  const user = await requireRole("HOUSE_ADMIN");
  const i = z.object({ jobId: uuid, note: z.string().max(300) }).safeParse({ jobId, note });
  if (!i.success) return { ok: false as const, message: "Something is off with that." };
  const r = await resolveProblem(user, i.data.jobId, i.data.note);
  revalidatePath("/warehouse-desk");
  return r;
}

export async function decideProposalAction(id: string, decision: "APPROVE" | "DECLINE") {
  const user = await requireRole("HOUSE_ADMIN");
  const i = z.object({ id: uuid, decision: z.enum(["APPROVE", "DECLINE"]) }).safeParse({ id, decision });
  if (!i.success) return { ok: false as const, message: "Something is off with that." };
  const r = await decideSubstitution(user, i.data.id, i.data.decision);
  revalidatePath("/warehouse-desk");
  return r;
}
