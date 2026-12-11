"use client";
import * as React from "react";
import { submitWith } from "@/lib/ui/submit";
import { Button } from "@/components/ui/button";
import { FileField, Textarea } from "@/components/ui/inputs";
import { BookingStepper } from "@/components/ui/booking";
import { cn } from "@/lib/utils";
import { SHOOT_TYPES, SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { createBriefAction, type BriefState } from "@/app/(creator)/new-shoot/actions";

export function BriefForm() {
  const [state, action, pending] = React.useActionState<BriefState, FormData>(createBriefAction, null);
  const [type, setType] = React.useState<string>("");
  return (
    <form onSubmit={submitWith(action)} noValidate className="mx-auto max-w-[640px] space-y-6">
      <BookingStepper steps={["Brief", "Kit", "Dates and funding"]} current={0} />
      <div>
        <h1 className="text-2xl md:text-3xl">What are you shooting?</h1>
        <p className="mt-1 text-ink-2">Pick a shoot type, or upload your brief. Our team builds a kit for you.</p>
      </div>
      {state?.message && <p role="alert" className="rounded-control border border-coral px-3 py-2 text-sm text-coral">{state.message}</p>}
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-ink-2">Shoot type</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="radiogroup">
          {SHOOT_TYPES.map((t) => (
            <label key={t} className={cn("flex min-h-14 cursor-pointer items-center justify-center rounded-card border px-3 text-center text-sm font-medium transition-colors ring-within focus-within:border-iris", type === t ? "border-iris bg-iris-soft text-ink" : "border-line-strong bg-surface text-ink-2 hover:text-ink")}>
              <input type="radio" name="shootType" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
              {SHOOT_TYPE_LABEL[t]}
            </label>
          ))}
        </div>
        {state?.errors?.shootType && <p className="mt-2 text-xs text-coral">{state.errors.shootType}</p>}
      </fieldset>
      <FileField name="brief" label="Brief (optional)" accept="image/jpeg,image/png,image/webp,application/pdf" hint="PDF or image, up to 5 MB" />
      <Textarea name="notes" label="Notes (optional)" rows={4} hint="Locations, number of shoot days, anything we should know." />
      <Button type="submit" variant="primary" loading={pending}>Send to our team</Button>
    </form>
  );
}
