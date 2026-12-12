"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { DropZone, Input, Select, Textarea } from "@/components/ui/inputs";
import { requirementsFields } from "./requirements-fields";
import { HairList } from "@/components/ui/hair";
import { cn } from "@/lib/utils";
import { SHOOT_TYPES, SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { createBriefAction, type BriefState } from "@/app/(creator)/brief/actions";

export interface DemoBrief { id: string; title: string; from: string }

/**
 * Stage 01. A PDF dropped on a frame of hairlines, or the words pasted, or one of the demo briefs. Whatever goes in,
 * the next screen reads it and a kit comes out.
 */
export function BriefForm({ demos }: { demos: DemoBrief[] }) {
  const [state, action, pending] = React.useActionState<BriefState, FormData>(createBriefAction, null);
  const [file, setFile] = React.useState<File | null>(null);
  const [type, setType] = React.useState("");
  const [picked, setPicked] = React.useState<string | null>(null);
  const form = React.useRef<HTMLFormElement>(null);

  function send(demo?: string) {
    const fd = new FormData(form.current!);
    if (file) fd.set("brief", file);
    if (demo) { fd.set("demo", demo); setPicked(demo); }
    React.startTransition(() => action(fd));
  }

  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); send(); }} noValidate className="grid gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <div className="space-y-8">
        <DropZone label={file ? file.name : "Drop a PDF here."} hint={file ? "Ready to read · choose another to replace it" : "PDF · up to 5 MB"} accept="application/pdf" onFiles={(f) => f[0] && setFile(f[0])} state={pending && !picked ? "loading" : "idle"} />
        <Textarea name="text" label="Or paste the words of it" rows={6} placeholder="Shoot type, days, location, light, what you have to deliver…" hint="We read it for the shoot type, days, location, light and deliverables." />

        <fieldset className="space-y-5 border-t border-line pt-6" data-requirements-form>
          <legend className="mono mb-1 pr-3 text-fg-muted">Or tell us the details · anything you leave blank we assume, and say so</legend>
          {requirementsFields({ Input, Select })}
        </fieldset>

        {state && !state.ok && (
          <div role="alert" className="space-y-4">
            <p className="mono text-accent">Error · {state.message}</p>
            {state.needsType && (
              <fieldset>
                <legend className="mono mb-2 text-fg-muted">Shoot type</legend>
                <div className="flex flex-wrap gap-3" role="radiogroup">
                  {SHOOT_TYPES.map((t) => (
                    <label key={t} className={cn("ring-within mono flex min-h-11 cursor-pointer items-center rounded-pill border px-6 transition-colors duration-[var(--t-fast)]", type === t ? "border-ink bg-ink text-canvas" : "border-ink text-ink hover:border-accent hover:text-accent")}>
                      <input type="radio" name="shootType" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />{SHOOT_TYPE_LABEL[t]}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        )}
        <Button type="submit" variant="primary" size="lg" loading={pending && !picked}>Read the brief</Button>
      </div>

      <section aria-labelledby="demo-h">
        <h2 id="demo-h" className="mono mb-3 font-normal text-fg-muted">Or start from a demo brief</h2>
        <HairList>
          {demos.map((d) => (
            <li key={d.id}>
              <button type="button" disabled={pending} onClick={() => send(d.id)} aria-busy={pending && picked === d.id || undefined}
                className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-line py-4 text-left transition-colors duration-[var(--t-fast)] hover:text-accent disabled:cursor-wait">
                <span className="min-w-0"><span className="display block text-2xl">{d.title}</span><span className="mono mt-1 block text-fg-muted">{d.from}</span></span>
                <span className="mono shrink-0">{pending && picked === d.id ? "Reading…" : "Use this"}<span aria-hidden className="ml-2 inline-block transition-transform duration-[var(--t-base)] group-hover:translate-x-1">→</span></span>
              </button>
            </li>
          ))}
        </HairList>
        <p className="mono mt-3 text-fg-muted">Demo data · written like the briefs brands send</p>
      </section>
    </form>
  );
}
