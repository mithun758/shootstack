"use server";
import { redirect } from "next/navigation";
import { devAuthEnabled, startSession } from "@/lib/auth/session";
import { createCreatorAccount } from "@/lib/db/creators";
import { consentFrom, signupSchema } from "@/lib/validation/creator";

export type SignupState = { ok: false; errors: Record<string, string>; message?: string } | null;

export async function signupAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  if (!devAuthEnabled()) return { ok: false, errors: {}, message: "Sign-up opens soon." };
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  const errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
  const file = formData.get("idDocument");
  if (!(file instanceof File) || file.size === 0) errors.idDocument = "Upload a photo or scan of your government ID";
  if (!parsed.success || !(file instanceof File) || file.size === 0) return { ok: false, errors, message: "Check the highlighted fields" };

  const r = await createCreatorAccount({ ...parsed.data, whatsappOptIn: consentFrom(formData.get("whatsapp")) }, file);
  if (!r.ok) return { ok: false, errors: r.field ? { [r.field]: r.message } : {}, message: r.field ? undefined : r.message };
  await startSession(r.userId);
  redirect("/shoots");
}
