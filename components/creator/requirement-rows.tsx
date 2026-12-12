"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/inputs";
import { requirementGroup, type FieldGroup } from "./requirements-fields";
import { updateRequirementAction } from "@/app/(creator)/shoots/[id]/actions";
import { ORIGIN_LABEL, inr, type RequirementRow, type RowKey } from "@/lib/requirements-view";
import { cn } from "@/lib/utils";

export interface CapFix { fromName: string; toName: string; savingPaise: number }
const GROUP: Record<RowKey, FieldGroup> = { shootType: "shootType", dates: "dates", days: "days", city: "city", setting: "city", items: "items", budget: "budget", crew: "crew", deliverables: "deliverables" };

/**
 * The resolved requirements as ruled rows: label, value, and where the value came from. ENTERED in ink, FROM BRIEF in
 * secondary ink, ASSUMED in the accent. "Change" turns that row into its own little form; saving builds the kit again.
 */
export function RequirementRows({ briefId, rows, summary, editable, overCapPaise = 0, fixes = [], notStocked = [], values = {} }: {
  briefId: string; rows: RequirementRow[]; summary: string; editable: boolean; overCapPaise?: number; fixes?: CapFix[]; notStocked?: { name: string; qty: number; alternatives: string[] }[]; values?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState<RowKey | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function save(e: React.FormEvent<HTMLFormElement>, key: RowKey) {
    e.preventDefault(); setBusy(true); setError(null);
    const r = await updateRequirementAction(briefId, GROUP[key], new FormData(e.currentTarget)).catch(() => ({ ok: false as const, message: "We could not save that. Try again." }));
    if (!r.ok) { setBusy(false); return setError(r.message); }
    toast.success("Kit rebuilt"); setOpen(null);
    React.startTransition(() => router.refresh());
    setBusy(false);
  }

  return (
    <section aria-label="Your requirements" data-requirements className="mb-10">
      <p className="mono mb-3 text-fg-muted" data-requirements-summary aria-live="polite">{busy ? "REBUILDING KIT…" : summary}</p>
      <ul className={cn("border-t border-line transition-opacity duration-[var(--t-base)]", busy && "opacity-50")}>
        {rows.map((r) => (
          <li key={r.key} data-requirement={r.key} data-origin={r.origin} className="border-b border-line py-3">
            <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-baseline gap-x-4 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_8.5rem_4rem]">
              <span className="mono text-fg-muted">{r.label}</span>
              <span className="min-w-0 text-[15px] text-ink">{r.value}</span>
              <span className={cn("mono hidden sm:block", r.origin === "ENTERED" && "text-ink", r.origin === "FROM_BRIEF" && "text-ink-2", r.origin === "ASSUMED" && "text-accent")} data-origin-tag>{ORIGIN_LABEL[r.origin]}</span>
              <span className="flex flex-col items-end gap-1 sm:flex-row sm:justify-end">
                <span className={cn("mono sm:hidden", r.origin === "ASSUMED" ? "text-accent" : "text-ink-2")}>{ORIGIN_LABEL[r.origin]}</span>
                {editable && <button type="button" onClick={() => { setOpen(open === r.key ? null : r.key); setError(null); }} aria-expanded={open === r.key} aria-label={`Change ${r.label}`} className={cn("link-draw mono", r.origin === "ASSUMED" ? "text-accent" : "text-fg-muted")}>{open === r.key ? "Close" : "Change"}</button>}
              </span>
            </div>
            {open === r.key && (
              <form onSubmit={(e) => save(e, r.key)} className="mt-4 max-w-[34rem] space-y-4" data-requirement-form={r.key}>
                {requirementGroup(GROUP[r.key], { Input, Select }, values)}
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                <Button type="submit" variant="primary" loading={busy}>Rebuild the kit</Button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {notStocked.map((n) => (
        <div key={n.name} role="status" data-missing className="mt-4 border-l-2 border-accent pl-4">
          <p className="mono text-accent">{n.name.toUpperCase()} · NOT STOCKED BY THIS HOUSE</p>
          <p className="mt-1 text-sm text-ink-2">{n.alternatives.length ? `Closest here: ${n.alternatives.join(", ")}. Add one from the list below.` : "Nothing similar is free here. Try another house or other dates."}</p>
        </div>
      ))}
      {overCapPaise > 0 && (
        <div role="status" data-over-cap className="mt-4 border-l-2 border-accent pl-4">
          <p className="mono text-accent">{inr(overCapPaise)} OVER YOUR CAP</p>
          {fixes.length > 0 && <ul className="mt-2 space-y-1 text-sm text-ink-2">{fixes.map((f) => <li key={f.fromName + f.toName}>Swap {f.fromName} for {f.toName} to save {inr(f.savingPaise)}</li>)}</ul>}
        </div>
      )}
    </section>
  );
}
