"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";
import { spring } from "@/components/motion/presets";

const field = "min-h-11 w-full rounded-control border bg-sunken px-3 text-sm text-ink placeholder:text-ink-3 transition-colors border-line-strong hover:border-ink-3 focus-visible:border-iris disabled:cursor-not-allowed disabled:opacity-45";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input"> & { label: string; error?: string; hint?: string }>(
  function Input({ label, error, hint, id, className, ...rest }, ref) {
    const auto = React.useId();
    const fid = id ?? auto;
    const note = error ?? hint;
    return (
      <div className="space-y-1.5">
        <label htmlFor={fid} className="text-xs font-medium text-ink-2">{label}</label>
        <input ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={note ? `${fid}-note` : undefined}
          className={cn(field, error && "border-coral", className)} {...rest} />
        {note && <p id={`${fid}-note`} className={cn("text-xs", error ? "text-coral" : "text-ink-2")}>{note}</p>}
      </div>
    );
  },
);

/** Six boxes, one hidden input underneath for paste and autofill. */
export function OtpField({ length = 6, value, onChange, error, disabled }: { length?: number; value: string; onChange: (v: string) => void; error?: string; disabled?: boolean }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [focused, setFocused] = React.useState(false);
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-ink-2" id="otp-label">One-time code</span>
      <div className="relative" onClick={() => ref.current?.focus()}>
        <input ref={ref} aria-labelledby="otp-label" inputMode="numeric" autoComplete="one-time-code" maxLength={length} disabled={disabled}
          value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, length))}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0" />
        <div className="flex gap-2" aria-hidden>
          {Array.from({ length }, (_, i) => {
            const active = focused && i === Math.min(value.length, length - 1);
            return (
              <motion.div key={i} animate={{ scale: active ? 1.04 : 1 }} transition={spring}
                className={cn("flex h-12 min-w-11 flex-1 items-center justify-center rounded-control border bg-sunken font-mono text-lg tnum",
                  error ? "border-coral" : active ? "border-iris" : "border-line-strong", disabled && "opacity-45")}>
                {value[i] ?? ""}
              </motion.div>
            );
          })}
        </div>
      </div>
      {error && <p className="text-xs text-coral">{error}</p>}
    </div>
  );
}

export function DropZone({ label, accept, onFiles, error, state = "idle", hint }: {
  label: string; accept?: string; onFiles: (f: File[]) => void; error?: string; hint?: string; state?: "idle" | "loading";
}) {
  const [over, setOver] = React.useState(false);
  const calm = useReducedMotion();
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1.5">
      <button type="button" onClick={() => input.current?.click()} disabled={state === "loading"}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }}
        className={cn("relative flex min-h-32 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-card border border-dashed bg-sunken px-4 py-6 text-center transition-all",
          over ? "border-iris shadow-[0_0_0_4px_var(--primary-soft)]" : "border-line-strong hover:border-ink-3", error && "border-coral")}>
        <UploadCloud size={24} strokeWidth={1.5} className={over ? "text-iris-text" : "text-ink-2"} aria-hidden />
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-ink-2">{hint ?? "Drop a file here or choose one"}</span>
        {state === "loading" && !calm && (
          <motion.span aria-hidden className="absolute inset-x-0 top-0 h-px bg-iris" initial={{ y: 0 }} animate={{ y: 120 }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }} />
        )}
      </button>
      <input ref={input} type="file" hidden accept={accept} onChange={(e) => e.target.files && onFiles([...e.target.files])} />
      {error && <p className="text-xs text-coral">{error}</p>}
    </div>
  );
}

export const Select = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select"> & { label: string; error?: string }>(
  function Select({ label, error, id, className, children, ...rest }, ref) {
    const auto = React.useId();
    const fid = id ?? auto;
    return (
      <div className="space-y-1.5">
        <label htmlFor={fid} className="text-xs font-medium text-ink-2">{label}</label>
        <select ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={error ? `${fid}-note` : undefined} className={cn(field, "appearance-auto pr-8", error && "border-coral", className)} {...rest}>{children}</select>
        {error && <p id={`${fid}-note`} className="text-xs text-coral">{error}</p>}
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
      <div className="space-y-1.5">
        <label htmlFor={fid} className="text-xs font-medium text-ink-2">{label}</label>
        <textarea ref={ref} id={fid} aria-invalid={!!error || undefined} aria-describedby={note ? `${fid}-note` : undefined} className={cn(field, "min-h-24 py-2.5", error && "border-coral", className)} {...rest} />
        {note && <p id={`${fid}-note`} className={cn("text-xs", error ? "text-coral" : "text-ink-2")}>{note}</p>}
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
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-medium text-ink-2">{label}</label>
      <label htmlFor={id} className={cn("flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border border-dashed bg-sunken px-3 text-sm transition-colors hover:border-ink-3 ring-within focus-within:border-iris", error ? "border-coral" : "border-line-strong")}>
        <input id={id} name={name} type="file" accept={accept} className="sr-only" aria-describedby={note ? `${id}-note` : undefined} aria-invalid={!!error || undefined}
          onChange={(e) => setFileName(e.target.files?.[0]?.name)} />
        <UploadCloud size={18} strokeWidth={1.5} aria-hidden className="shrink-0 text-ink-2" />
        <span className={cn("min-w-0 truncate", fileName ? "text-ink" : "text-ink-2")}>{fileName ?? "Choose a file"}</span>
      </label>
      {note && <p id={`${id}-note`} className={cn("text-xs", error ? "text-coral" : "text-ink-2")}>{note}</p>}
    </div>
  );
}
