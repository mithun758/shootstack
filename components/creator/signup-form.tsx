"use client";
import * as React from "react";
import Link from "next/link";
import { submitWith } from "@/lib/ui/submit";
import { Button } from "@/components/ui/button";
import { FileField, Input, OtpField } from "@/components/ui/inputs";
import { Notice, PhoneField, useCountdown } from "@/components/auth/login-form";
import { countdown } from "@/lib/auth/otp";
import { requestCodeAction } from "@/lib/actions/auth";
import { signupAction, type SignupState } from "@/lib/actions/signup";

/** Renter sign-up: details, the number proved by a one-time code, and an ID for the house to check. */
export function SignupForm() {
  const [state, action, pending] = React.useActionState<SignupState, FormData>(signupAction, null);
  const [phone, setPhone] = React.useState("");
  const [code, setCode] = React.useState("");
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [resendIn, setResendIn] = React.useState<number | null>(null);
  const [sending, setSending] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const left = useCountdown(resendIn);
  const e = state?.errors ?? {};
  const today = new Date().toISOString().slice(0, 10);

  async function sendCode() {
    setSending(true); setProblem(null);
    const r = await requestCodeAction({ phone, purpose: "signup" }).catch((): { ok: false; message: string } => ({ ok: false, message: "We could not send a code. Try again." }));
    setSending(false);
    if (!r.ok) return setProblem(r.message);
    setSentTo(r.masked); setResendIn(r.resendInSeconds); setCode("");
  }

  return (
    <form onSubmit={submitWith(action)} noValidate className="space-y-7">
      {state?.message && <Notice>{state.message}</Notice>}
      <Input name="name" label="Full name" autoComplete="name" error={e.name} />
      <Input name="dob" label="Date of birth" type="date" max={today} autoComplete="bday" error={e.dob} hint="You need to be 18 or over" />
      <Input name="socialHandle" label="Instagram or YouTube handle" placeholder="@yourhandle" autoCapitalize="none" error={e.socialHandle} />

      <div className="space-y-3">
        <PhoneField value={phone} onChange={setPhone} error={!!e.phone} />
        {e.phone && <p className="mono text-accent">Error · {e.phone}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="button" variant="secondary" loading={sending} disabled={phone.replace(/\D/g, "").length < 10 || left > 0} onClick={() => void sendCode()}>{sentTo ? (left > 0 ? `Resend in ${countdown(left)}` : "Send a new code") : "Send code"}</Button>
          {sentTo && <span className="mono text-fg-muted" role="status">Code sent to {sentTo}</span>}
        </div>
        {problem && <Notice>{problem}</Notice>}
      </div>
      {sentTo && <div><OtpField value={code} onChange={setCode} error={e.code} /><input type="hidden" name="code" value={code} /></div>}

      <FileField name="idDocument" label="Government ID" accept="image/jpeg,image/png,image/webp,application/pdf" error={e.idDocument} hint="Aadhaar, passport or driving licence. JPEG, PNG, WebP or PDF, up to 5 MB. Only our team sees it." />
      <label className="ring-within flex cursor-pointer items-start gap-3 border-y border-line py-4 text-sm">
        <input type="checkbox" name="whatsapp" className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
        <span><span className="block font-medium">Send me updates on WhatsApp</span><span className="mono mt-1 block normal-case tracking-[0.04em] text-fg-muted">Booking approvals, payment and pickup reminders on this number. Optional, and you can change it later.</span></span>
      </label>
      <Button type="submit" variant="primary" size="lg" loading={pending}>Create account</Button>
      <p className="mono text-fg-muted">Already have an account? <Link href="/login" className="link-draw text-ink">Sign in</Link></p>
    </form>
  );
}
