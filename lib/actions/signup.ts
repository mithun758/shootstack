"use server";
import { redirect } from "next/navigation";
import { startSession } from "@/lib/auth/session";
import { createCreatorAccount } from "@/lib/db/creators";
import { verifyOtp } from "@/lib/db/otp";
import { OTP } from "@/lib/auth/otp";
import { DOC_MAX_BYTES, consentFrom, signupSchema, sniffDocument } from "@/lib/validation/creator";

export type SignupState = { ok: false; errors: Record<string, string>; message?: string } | null;

const CODE_WORDS = { wrong: "That code is not right.", expired: "That code has expired. Ask for a new one.", locked: "Too many tries. Ask for a new code.", none: "Send a code to this number first." } as const;

export async function signupAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  const errors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
  const file = formData.get("idDocument");
  if (!(file instanceof File) || file.size === 0) errors.idDocument = "Upload a photo or scan of your government ID";
  if (!parsed.success || !(file instanceof File) || file.size === 0) return { ok: false, errors, message: "Check the highlighted fields" };

  // Check the file before the code is spent: a wrong file should not cost a person a new code.
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.size > DOC_MAX_BYTES) return { ok: false, errors: { idDocument: "That file is too large. Try one under 5 MB" }, message: "Check the highlighted fields" };
  if (!sniffDocument(bytes)) return { ok: false, errors: { idDocument: "Use a JPEG, PNG, WebP or PDF file" }, message: "Check the highlighted fields" };

  // The number has to be proved before anything is created for it.
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== OTP.LENGTH) return { ok: false, errors: { code: "Enter the six-digit code we sent you." }, message: "Check the highlighted fields" };
  const v = await verifyOtp(parsed.data.phone, code);
  if (!v.ok) return { ok: false, errors: { code: CODE_WORDS[v.reason] }, message: "Check the highlighted fields" };

  const r = await createCreatorAccount({ ...parsed.data, whatsappOptIn: consentFrom(formData.get("whatsapp")) }, file);
  if (!r.ok) return { ok: false, errors: r.field ? { [r.field]: r.message } : {}, message: r.field ? undefined : r.message };
  await startSession(r.userId);
  redirect("/shoots");
}
