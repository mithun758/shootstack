"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/** Underline fields: a mono label above, a 1px control boundary below, an accent rule when focused. */
const field = "min-h-11 w-full rounded-none border-0 border-b bg-transparent px-0 text-[16px] text-ink placeholder:text-ink-3 transition-colors duration-[var(--t-fast)] border-line-strong hover:border-ink focus-visible:border-accent disabled:cursor-not-allowed disabled:text-ink-3 focus-visible:outline-none focus-visible:shadow-[0_1px_0_0_var(--fg-accent)]";
const labelCls = "mono text-fg-muted";
const noteCls = (error?: boolean) => cn("mono normal-case tracking-[0.04em]", error ? "text-accent" : "text-fg-muted");

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input"> & { label: string; error?: string; hint?: string }>(
  function Input({ label, error, hint, id, className, ...rest }, ref) {
    const auto = React.useId();
    const fid = id ?? auto;
    const note = error ?? hint;
    return (
      <div className="space-y-1">
        <label htmlFor={fid} className={labelCls}>{label}</label>
        <input ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={note ? `${fid}-note` : undefined}
          className={cn(field, error && "border-accent", className)} {...rest} />
        {note && <p id={`${fid}-note`} className={noteCls(!!error)}>{error ? `ERROR · ${error}` : note}</p>}
      </div>
    );
  },
);

/** Six ruled cells, one hidden input underneath for paste and autofill. */
export function OtpField({ length = 6, value, onChange, error, disabled }: { length?: number; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [focused, setFocused] = React.useState(false);
  return (
    <div className="space-y-1">
      <span className={labelCls} id="otp-label">One-time code</span>
      <div className="relative" onClick={() => ref.current?.focus()}>
        <input ref={ref} aria-labelledby="otp-label" inputMode="numeric" autoComplete="one-time-code" maxLength={length} disabled={disabled}
          value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0" />
        <div className="flex gap-3" aria-hidden>
          {Array.from({ length }, (_, i) => {
            const active = focused && i === Math.min(value.length, length - 1);
            return (
              <div key={i} className={cn("flex h-12 min-w-11 flex-1 items-center justify-center border-b font-mono text-xl tnum transition-colors duration-[var(--t-fast)]",
                error ? "border-accent" : active ? "border-accent" : "border-line-strong", disabled && "text-ink-3")}>
                {value[i] ?? ""}
              </div>
            );
          })}
        </div>
      </div>
      {error && <p className={noteCls(true)}>ERROR · {error}</p>}
    </div>
  );
}

/** A frame made of hairlines. Its corner brackets draw in on hover, focus and drag. */
export function DropZone({ label, accept, onFiles, error, state = "idle", hint }: {
  label: string; accept?: string; onFiles: (f: File[]) => void; error?: string; hint?: string; state?: "idle" | "loading";
}) {
  const [over, setOver] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1">
      <button type="button" onClick={() => input.current?.click()} disabled={state === "loading"} data-over={over}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
        className="dropframe relative flex min-h-40 w-full flex-col items-start justify-end gap-1 px-6 py-6 text-left">
        <span aria-hidden className="bracket tl" /><span aria-hidden className="bracket tr" /><span aria-hidden className="bracket bl" /><span aria-hidden className="bracket br" />
        <span className="display text-2xl">{label}</span>
        <span className="mono text-fg-muted">{state === "loading" ? "Reading…" : hint ?? "Drop a file here or choose one"}</span>
      </button>
      <input ref={input} type="file" hidden accept={accept} onChange={(e) => e.target.files && onFiles([...e.target.files])} />
      {error && <p className={noteCls(true)}>ERROR · {error}</p>}
    </div>
  );
}

export const Select = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select"> & { label: string; error?: string }>(
  function Select({ label, error, id, className, children, ...rest }, ref) {
    const auto = React.useId();
    const fid = id ?? auto;
    return (
      <div className="space-y-1">
        <label htmlFor={fid} className={labelCls}>{label}</label>
        <select ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={error ? `${fid}-note` : undefined} className={cn(field, "appearance-auto pr-8", error && "border-accent", className)} {...rest}>{children}</select>
        {error && <p id={`${fid}-note`} className={noteCls(true)}>ERROR · {error}</p>}
      </div>
    );
  },
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea"> & { label: string; error?: string; hint?: string }>(
  function Textarea({ label, error, hint, id, className, ...rest }, ref) {
    const auto = React.useId();
    const fid = id ?? auto;
    const note = error ?? hint;
    return (
      <div className="space-y-1">
        <label htmlFor={fid} className={labelCls}>{label}</label>
        <textarea ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={note ? `${fid}-note` : undefined} className={cn(field, "min-h-24 py-2.5", error && "border-accent", className)} {...rest} />
        {note && <p id={`${fid}-note`} className={noteCls(!!error)}>{error ? `ERROR · ${error}` : note}</p>}
      </div>
    );
  },
);

/** Native file input so the file travels with the form. Shows the chosen name; never relies on colour alone. */
export function FileField({ label, name, accept, error, hint }: { label: string; name: string; accept?: string; error?: string; hint?: string }) {
  const id = React.useId();
  const [fileName, setFileName] = React.useState<string>();
  const note = error ?? hint;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={labelCls}>{label}</label>
      <label htmlFor={id} className={cn("ring-within flex min-h-11 w-full cursor-pointer items-center gap-3 border-b px-0 text-[16px] transition-colors duration-[var(--t-fast)] hover:border-ink", error ? "border-accent" : "border-line-strong")}>
        <input id={id} name={name} type="file" accept={accept} className="sr-only" aria-describedby={note ? `${id}-note` : undefined} aria-invalid={!!error || undefined}
          onChange={(e) => setFileName(e.target.files?.[0]?.name)} />
        <span className="mono shrink-0 border border-ink px-3 py-1">Choose</span>
        <span className={cn("min-w-0 truncate", fileName ? "text-ink" : "text-ink-3")}>{fileName ?? "No file chosen"}</span>
      </label>
      {note && <p id={`${id}-note`} className={noteCls(!!error)}>{error ? `ERROR · ${error}` : note}</p>}
    </div>
  );
}
