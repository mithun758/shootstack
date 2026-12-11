"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dot } from "@/components/ui/mono";
import { FIELD_LABEL, FIELD_ORDER, type Extracted } from "@/lib/domain/brief-extract";
import { cn } from "@/lib/utils";

const ROW_MS = 750;   // one field every three-quarters of a second
const TYPE_MS = 16;   // and each value types in at this speed

/** What each field reads as: the confirmed shoot type, or what the brief said, or that it said nothing. */
export function readoutValues(e: Extracted, typeLabel: string): { key: (typeof FIELD_ORDER)[number]; label: string; value: string | null }[] {
  const v = {
    shootType: typeLabel,
    days: e.days ? `${e.days} ${e.days === 1 ? "day" : "days"}` : null,
    location: e.location,
    light: e.light,
    deliverables: e.deliverables.length ? e.deliverables.join("\n") : null,
  } as const;
  return FIELD_ORDER.map((key) => ({ key, label: FIELD_LABEL[key], value: v[key] }));
}

/**
 * The brief on the left with a 1px accent line moving down it; on the right the fields it gave up, one by one, each
 * typed in and then confirmed with a dot. Without animation (reduced motion) everything is simply there.
 */
export function ReadingView({ text, extracted, typeLabel, onContinue }: { text: string; extracted: Extracted; typeLabel: string; onContinue: () => void }) {
  const fields = React.useMemo(() => readoutValues(extracted, typeLabel), [extracted, typeLabel]);
  const [animate, setAnimate] = React.useState(false);
  const [row, setRow] = React.useState(0);          // how many rows have appeared
  const [chars, setChars] = React.useState(0);      // characters typed in the newest row
  const [confirmed, setConfirmed] = React.useState(0);
  const done = confirmed >= fields.length;

  React.useEffect(() => {
    const on = document.documentElement.classList.contains("js");
    setAnimate(on);
    if (!on) { setRow(fields.length); setConfirmed(fields.length); return; }
    const timers: number[] = [];
    fields.forEach((f, i) => {
      const start = 500 + i * ROW_MS;
      const len = (f.value ?? "NOT STATED").length;
      timers.push(window.setTimeout(() => { setRow(i + 1); setChars(0); }, start));
      const typeFor = Math.min(len * TYPE_MS, ROW_MS - 120);
      for (let c = 1; c <= len; c++) timers.push(window.setTimeout(() => setChars(c), start + (c / len) * typeFor));
      timers.push(window.setTimeout(() => setConfirmed(i + 1), start + typeFor + 80));
    });
    return () => timers.forEach(window.clearTimeout);
  }, [fields]);

  const total = 500 + fields.length * ROW_MS;
  return (
    <div className="grid gap-12 lg:grid-cols-2">
      <section aria-label="Your brief" className="relative min-w-0 overflow-clip border-y border-line py-5">
        <pre className="mono max-h-[420px] overflow-hidden whitespace-pre-wrap break-words text-[12px] normal-case leading-6 tracking-[0.04em] text-ink-2">{text.slice(0, 1400)}{text.length > 1400 ? "\n…" : ""}</pre>
        {animate && !done && <span aria-hidden className="reading-scan absolute inset-x-0 top-0 h-full border-t border-accent" style={{ animationDuration: `${total}ms` }} />}
      </section>

      <section aria-label="What we read" aria-live="polite" className="min-w-0">
        <ul className="border-t border-line">
          {fields.map((f, i) => {
            const visible = i < row;
            const live = i === row - 1 && confirmed <= i && animate;
            const shown = f.value ?? "NOT STATED";
            return (
              <li key={f.key} data-field={f.key} style={visible ? undefined : { visibility: "hidden" }} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-line py-4">
                <span className="mono text-fg-muted">{f.label}</span>
                <span className={cn("display whitespace-pre-line", f.key === "deliverables" ? "text-xl" : "text-2xl", !f.value && "text-fg-muted")}>{live ? shown.slice(0, chars) : shown}{live && <span aria-hidden className="ml-0.5 inline-block h-[0.8em] w-px translate-y-[0.1em] bg-ink" />}</span>
                <Dot kind={i < confirmed && f.value ? "active" : "pending"} />
              </li>
            );
          })}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button variant="primary" size="lg" disabled={!done} onClick={onContinue} autoFocus={done}>See your kit</Button>
          {!done && <span className="mono text-fg-muted">Reading…</span>}
        </div>
      </section>
    </div>
  );
}
