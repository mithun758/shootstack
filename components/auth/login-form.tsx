"use client";
import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { OtpField } from "@/components/ui/inputs";
import { countdown } from "@/lib/auth/otp";
import { loginAction, requestCodeAction } from "@/lib/actions/auth";

/** A mono line with an accent dot: how every sign-in problem is said. Never red. */
export function Notice({ children, live = true }: { children: React.ReactNode; live?: boolean }) {
  return <p role={live ? "alert" : undefined} className="mono flex items-center gap-2 text-ink"><span aria-hidden className="inline-block size-[7px] shrink-0 rounded-pill bg-accent" />{children}</p>;
}

/** Counts down once a second from a number of seconds. Zero means "you can ask again". */
export function useCountdown(seconds: number | null) {
  const [left, setLeft] = React.useState(0);
  React.useEffect(() => {
    if (seconds === null) return setLeft(0);
    const end = Date.now() + seconds * 1000;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const t = window.setInterval(tick, 500);
    return () => window.clearInterval(t);
  }, [seconds]);
  return left;
}

export function PhoneField({ value, onChange, disabled, error }: { value: string; onChange: (v: string) => void; disabled?: boolean; error?: boolean }) {
  return (
    <div className="space-y-1">
      <label htmlFor="phone" className="mono text-fg-muted">Mobile number</label>
      <div className={`flex min-h-11 items-center gap-3 border-b transition-colors duration-[var(--t-fast)] focus-within:border-accent ${error ? "border-accent" : "border-line-strong"}`}>
        <span aria-hidden className="mono text-ink">+91</span>
        <input id="phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" value={value} disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/[^\d\s]/g, "").slice(0, 12))} aria-describedby="phone-note"
          className="tnum min-h-11 w-full border-0 bg-transparent px-0 text-[20px] text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none disabled:text-ink-3" />
      </div>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  const [phone, setPhone] = React.useState("");
  const [code, setCode] = React.useState("");
  const [sent, setSent] = React.useState<{ masked: string; resendIn: number } | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<"send" | "verify" | null>(null);
  const [retry, setRetry] = React.useState<number | null>(null);
  const left = useCountdown(sent ? sent.resendIn : retry);

  async function send() {
    setBusy("send"); setProblem(null); setCode("");
    const r = await requestCodeAction({ phone, purpose: "login" }).catch((): { ok: false; message: string; retryInSeconds?: number } => ({ ok: false, message: "We could not send a code. Try again." }));
    setBusy(null);
    if (!r.ok) { setRetry(r.retryInSeconds ?? null); return setProblem(r.message); }
    setRetry(null); setSent({ masked: r.masked, resendIn: r.resendInSeconds });
  }
  async function verify() {
    setBusy("verify"); setProblem(null);
    const r = await loginAction({ phone, code, next }).catch(() => ({ ok: false as const, reason: "none" as const, message: "We could not check that code. Try again." }));
    setBusy(null); // a right code redirects, so we only get here with a problem
    if (r && !r.ok) { setProblem(r.reason === "wrong" && r.attemptsLeft ? `${r.message} ${r.attemptsLeft} left.` : r.message); if (r.reason !== "wrong") setCode(""); }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void (sent ? verify() : send()); }} noValidate className="space-y-8">
      <PhoneField value={phone} onChange={setPhone} disabled={!!sent} error={!!problem && !sent} />
      <p id="phone-note" className="sr-only">Indian mobile numbers only</p>
      {sent && (
        <div className="space-y-3">
          <OtpField value={code} onChange={setCode} error={undefined} disabled={busy === "verify"} />
          <p className="mono text-fg-muted" role="status">Code sent to {sent.masked}</p>
        </div>
      )}
      {problem && <Notice>{problem}{left > 0 && !sent ? ` · try again in ${countdown(left)}` : ""}</Notice>}
      <div className="flex flex-wrap items-center gap-4">
        {sent ? <Button type="submit" variant="primary" size="lg" loading={busy === "verify"} disabled={code.length < 6}>Verify</Button>
          : <Button type="submit" variant="primary" size="lg" loading={busy === "send"} disabled={phone.replace(/\D/g, "").length < 10 || left > 0}>Send code</Button>}
        {sent && (
          <button type="button" onClick={() => void send()} disabled={left > 0 || busy !== null} className="link-draw mono min-h-11 text-ink disabled:text-fg-muted disabled:no-underline">
            {left > 0 ? `Resend in ${countdown(left)}` : "Send a new code"}
          </button>
        )}
        {sent && <button type="button" onClick={() => { setSent(null); setCode(""); setProblem(null); }} className="link-draw mono min-h-11 text-ink-2">Change number</button>}
      </div>
      <p className="mono text-fg-muted">New renter? <Link href="/signup" className="link-draw text-ink">Create an account</Link></p>
    </form>
  );
}
