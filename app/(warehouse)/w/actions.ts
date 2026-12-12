"use server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { claimJob, proposeSubstitution, reportProblem, scanPick, swapSameModel } from "@/lib/db/jobs";

const uuid = z.string().uuid();
const code = z.string().trim().min(1, "Scan a label or type its code.").max(64);

export async function claimJobAction(jobId: string) {
  const user = await requireRole("WAREHOUSE");
  const i = uuid.safeParse(jobId);
  return i.success ? claimJob(user, i.data) : { ok: false as const, message: "Something is off with that job." };
}

export async function scanPickAction(args: { jobId: string; code: string }) {
  const user = await requireRole("WAREHOUSE");
  const i = z.object({ jobId: uuid, code }).safeParse(args);
  if (!i.success) return { ok: false as const, code: "UNKNOWN_LABEL" as const, message: i.error.issues[0]?.message ?? "Scan a label or type its code.", item: null };
  return scanPick(user, i.data);
}

export async function swapSameModelAction(args: { jobId: string; code: string; lineId: string }) {
  const user = await requireRole("WAREHOUSE");
  const i = z.object({ jobId: uuid, code, lineId: uuid }).safeParse(args);
  if (!i.success) return { ok: false as const, code: "NOT_IN_ORDER" as const, message: "Something is off with that swap.", item: null };
  return swapSameModel(user, i.data);
}

export async function proposeSubstitutionAction(args: { jobId: string; code: string; lineId: string }) {
  const user = await requireRole("WAREHOUSE");
  const i = z.object({ jobId: uuid, code, lineId: uuid }).safeParse(args);
  if (!i.success) return { ok: false as const, message: "Choose which item this replaces." };
  return proposeSubstitution(user, i.data);
}

export async function reportProblemAction(args: { jobId: string; lineId?: string; kind: "MISSING" | "DAMAGED" | "WRONG_COMPONENTS"; note: string }) {
  const user = await requireRole("WAREHOUSE");
  const i = z.object({ jobId: uuid, lineId: uuid.optional(), kind: z.enum(["MISSING", "DAMAGED", "WRONG_COMPONENTS"]), note: z.string().max(300) }).safeParse(args);
  if (!i.success) return { ok: false as const, message: "Something is off with that report." };
  return reportProblem(user, i.data);
}
