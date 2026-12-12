"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/guards";
import { createBriefFromRequirements } from "@/lib/db/requirements-kit";
import { hasAnyEntered, parseEntered } from "@/lib/validation/requirements";
import { storeDocument } from "@/lib/db/creators";
import { BUCKETS } from "@/lib/services/storage";
import { BRIEF_TEXT_MAX, textOfBrief } from "@/lib/services/brief-text";
import { extractBrief } from "@/lib/domain/brief-extract";
import { SHOOT_TYPES } from "@/lib/validation/creator";
import { DEMO_BRIEFS } from "@/prisma/demo-world";

export type BriefState = { ok: false; message: string; needsType?: boolean } | null;

const input = z.object({
  text: z.string().max(BRIEF_TEXT_MAX * 2, "That brief is too long. Paste the part about the shoot.").optional().transform((v) => (v ?? "").trim()),
  shootType: z.enum(SHOOT_TYPES).optional().catch(undefined),
});

/** A brief goes in as a file, as pasted text or as one of the demo briefs; a kit comes out. */
export async function createBriefAction(_prev: BriefState, formData: FormData): Promise<BriefState> {
  const user = await requireRole("CREATOR");
  const parsed = input.safeParse({ text: formData.get("text") ?? undefined, shootType: formData.get("shootType") || undefined });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check your brief and try again." };

  const ent = parseEntered(formData);
  if (!ent.ok) return { ok: false, message: ent.message };
  const entered = { ...ent.entered, shootType: ent.entered.shootType ?? parsed.data.shootType ?? null };

  let text = parsed.data.text;
  const demo = DEMO_BRIEFS.find((d) => d.id === formData.get("demo"));
  if (demo && !text) text = demo.text;
  let filePath: string | null = null;
  const file = formData.get("brief");
  if (file instanceof File && file.size > 0) {
    const read = await textOfBrief(file);
    if (!read.ok) {
      if (read.reason === "image") return { ok: false, message: "We can read PDFs and pasted text, but not pictures yet. Paste the words of the brief, or choose a demo brief." };
      return { ok: false, message: read.reason === "empty" ? "That PDF has no text we can read. Paste the words of the brief instead." : "Use a PDF up to 5 MB, or paste the text." };
    }
    const stored = await storeDocument(BUCKETS.briefs, user.id, file);
    if (!stored.ok) return { ok: false, message: stored.message };
    filePath = stored.path;
    text = [text, read.text].filter(Boolean).join("\n\n").slice(0, BRIEF_TEXT_MAX);
  }
  if (text.length < 20 && !hasAnyEntered(entered)) return { ok: false, message: "Drop a PDF, paste the brief, fill in the details, or choose a demo brief to start." };

  const extracted = extractBrief(text);
  const shootType = entered.shootType ?? extracted.shootType;
  if (!shootType && !(entered.items && entered.items.length)) return { ok: false, needsType: true, message: "We could not tell what you are shooting. Choose a shoot type, or say what gear you need, and we will build the kit." };

  const r = await createBriefFromRequirements(user, { text: text.slice(0, BRIEF_TEXT_MAX), filePath, entered, extracted });
  if (!r.ok) return { ok: false, message: r.message };
  redirect(`/shoots/${r.briefId}?reading=1`);
}
