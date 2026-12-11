"use client";
import * as React from "react";
import { submitWith } from "@/lib/ui/submit";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FileField, Input } from "@/components/ui/inputs";
import { signupAction, type SignupState } from "@/lib/actions/signup";

export function SignupForm() {
  const [state, action, pending] = React.useActionState<SignupState, FormData>(signupAction, null);
  const e = state?.errors ?? {};
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form onSubmit={submitWith(action)} noValidate className="space-y-4">
      {state?.message && <p role="alert" className="rounded-control border border-coral px-3 py-2 text-sm text-coral">{state.message}</p>}
      <Input name="name" label="Full name" autoComplete="name" error={e.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="dob" label="Date of birth" type="date" max={today} autoComplete="bday" error={e.dob} hint="You need to be 18 or over" />
        <Input name="phone" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" error={e.phone} className="tnum" />
      </div>
      <Input name="socialHandle" label="Instagram or YouTube handle" placeholder="@yourhandle" autoCapitalize="none" error={e.socialHandle} />
      <FileField name="idDocument" label="Government ID" accept="image/jpeg,image/png,image/webp,application/pdf" error={e.idDocument} hint="Aadhaar, passport or driving licence. JPEG, PNG, WebP or PDF, up to 5 MB. Only our team sees it." />
      <label className="flex cursor-pointer items-start gap-3 rounded-control border border-line p-3 text-sm">
        <input type="checkbox" name="whatsapp" className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
        <span><span className="block font-medium">Send me updates on WhatsApp</span><span className="block text-ink-2">Booking approvals, payment and pickup reminders on this number. Optional, and you can change it later.</span></span>
      </label>
      <Button type="submit" variant="primary" loading={pending} className="w-full">Create account</Button>
      <p className="text-center text-sm text-ink-2">Already have an account? <Link href="/login" className="font-medium text-ink underline underline-offset-4">Sign in</Link></p>
    </form>
  );
}
