"use client";
import { useSpring } from "@/components/motion/use-spring";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ArrowLeft, Camera, Check, CheckCircle2, ChevronRight, ImagePlus, PackageCheck, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScanViewfinder, PhotoGuideOverlay, type ScanState } from "@/components/ui/scan";
import { StatusPill } from "@/components/ui/status-pill";
import { fadeUp, spring } from "@/components/motion/presets";
import { IST, relativeWithClock } from "@/lib/domain/time";
import { formatInr } from "@/lib/domain/money";
import { checklistState, type ChecklistValue, type Condition, type Phase } from "@/lib/domain/handover";
import { cn } from "@/lib/utils";
import { confirmHandoverAction, scanItemAction } from "@/app/(warehouse)/scan/actions";
import type { HandoverTask, ScanBooking } from "@/lib/db/handovers";
import { PhotoCapture } from "./photo-capture";
import { useQrScanner } from "./use-scanner";
import { signOut } from "@/lib/actions/auth";

type View = "home" | "booking" | "scan" | "item" | "done";
interface Done { phase: Phase; name: string; scannedAt: string; completedBooking: boolean; lateFeePaise: number }

const Heading = React.forwardRef<HTMLHeadingElement, { children: React.ReactNode }>(function Heading({ children }, ref) {
  return <h1 ref={ref} tabIndex={-1} className="font-heading text-2xl font-semibold outline-none">{children}</h1>;
});

export function ScanApp({ houseName, pickups, out, start }: { houseName: string; pickups: ScanBooking[]; out: ScanBooking[]; start?: { bookingId: string; phase: Phase } | null }) {
  const router = useRouter();
  const known = start && [...pickups, ...out].some((b) => b.id === start.bookingId) ? start : null; // opened from a warehouse job
  const [view, setView] = React.useState<View>(known ? "booking" : "home");
  const [bookingId, setBookingId] = React.useState<string | null>(known?.bookingId ?? null);
  const [phase, setPhase] = React.useState<Phase>(known?.phase ?? "PICKUP");
  const [task, setTask] = React.useState<HandoverTask | null>(null);
  const [done, setDone] = React.useState<Done | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  const booking = [...pickups, ...out].find((b) => b.id === bookingId) ?? null;
  const go = (v: View) => setView(v);
  React.useEffect(() => { headingRef.current?.focus(); }, [view]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col px-4 pb-6 pt-4">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view} {...fadeUp} className="flex flex-1 flex-col">
          {view === "home" && <Home houseName={houseName} pickups={pickups} out={out} onOpen={(b, p) => { setBookingId(b.id); setPhase(p); go("booking"); }} />}
          {view === "booking" && booking && <BookingView ref={headingRef} booking={booking} phase={phase} onBack={() => go("home")} onScan={() => go("scan")} />}
          {view === "scan" && booking && <ScanView ref={headingRef} booking={booking} phase={phase} onBack={() => go("booking")} onTask={(t) => { setTask(t); go("item"); }} />}
          {view === "item" && task && <ItemFlow ref={headingRef} task={task} onBack={() => go("booking")} onDone={(d) => { setDone(d); router.refresh(); go("done"); }} />}
          {view === "done" && done && <DoneView ref={headingRef} done={done} onNext={() => go(done.completedBooking ? "home" : "scan")} onHome={() => go("home")} />}
        </motion.div>
      </AnimatePresence>
    </main>
  );
}

// ───────────────────────── Home ─────────────────────────

function Home({ houseName, pickups, out, onOpen }: { houseName: string; pickups: ScanBooking[]; out: ScanBooking[]; onOpen: (b: ScanBooking, p: Phase) => void }) {
  const card = (b: ScanBooking, p: Phase) => {
    const total = b.lines.length, count = b.lines.filter((l) => (p === "PICKUP" ? l.handedOver : l.returned)).length;
    return (
      <li key={b.id}>
        <button type="button" onClick={() => onOpen(b, p)} className="flex min-h-[72px] w-full items-center justify-between gap-3 rounded-card border border-line-strong bg-surface px-4 py-3 text-left active:bg-elevated">
          <span className="min-w-0">
            <span className="block truncate text-base font-semibold">{b.renterName}</span>
            <span className="block text-sm text-ink-2"><span className="font-mono">{b.code}</span> · {count} of {total} {p === "PICKUP" ? "handed over" : "back"}</span>
            {p === "RETURN" && b.returnAt && <span className="mt-1 block text-sm text-ink-2">Due {relativeWithClock(new Date(b.returnAt))}</span>}
            {b.overdue && <span className="mt-1.5 flex flex-wrap items-center gap-2"><StatusPill status="OVERDUE" />{b.lateFeePaise > 0 && <span className="tnum text-sm text-coral">Late fee so far {formatInr(b.lateFeePaise)}</span>}</span>}
          </span>
          <ChevronRight size={24} strokeWidth={1.5} aria-hidden className="shrink-0 text-ink-2" />
        </button>
      </li>
    );
  };
  return (
    <>
      <header className="mb-6"><p className="text-sm text-ink-2">{houseName}</p><h1 className="font-heading text-3xl font-semibold">Scan mode</h1></header>
      <section aria-labelledby="pk" className="mb-8">
        <h2 id="pk" className="mb-2 text-sm font-medium text-ink-2">Pickups today ({pickups.length})</h2>
        {pickups.length ? <ul className="space-y-2">{pickups.map((b) => card(b, "PICKUP"))}</ul> : <p className="rounded-card border border-dashed border-line-strong p-5 text-ink-2">No pickups today.</p>}
      </section>
      <section aria-labelledby="out" className="mb-8">
        <h2 id="out" className="mb-2 text-sm font-medium text-ink-2">Out on a shoot ({out.length})</h2>
        {out.length ? <ul className="space-y-2">{out.map((b) => card(b, "RETURN"))}</ul> : <p className="rounded-card border border-dashed border-line-strong p-5 text-ink-2">Nothing is out right now.</p>}
      </section>
      <form action={signOut} className="mt-auto"><Button type="submit" size="lg" className="w-full">Sign out</Button></form>
    </>
  );
}

// ───────────────────────── Booking ─────────────────────────

const BookingView = React.forwardRef<HTMLHeadingElement, { booking: ScanBooking; phase: Phase; onBack: () => void; onScan: () => void }>(function BookingView({ booking, phase, onBack, onScan }, ref) {
  const lines = booking.lines.map((l) => ({ ...l, done: phase === "PICKUP" ? l.handedOver : l.returned }));
  const left = lines.filter((l) => !l.done).length;
  return (
    <>
      <BackButton onClick={onBack} label="Jobs" />
      <Heading ref={ref}>{phase === "PICKUP" ? "Pickup" : "Return"} for {booking.renterName}</Heading>
      <p className="mt-1 text-ink-2"><span className="font-mono">{booking.code}</span>{phase === "RETURN" && booking.returnAt ? ` · Due ${relativeWithClock(new Date(booking.returnAt))}` : ""}</p>
      {booking.overdue && <p role="status" className="mt-3 flex flex-wrap items-center gap-2"><StatusPill status="OVERDUE" />{booking.lateFeePaise > 0 && <span className="tnum text-coral">Late fee so far {formatInr(booking.lateFeePaise)}</span>}</p>}
      <ul className="mt-6 space-y-2" aria-label="Items">
        {lines.map((l) => (
          <li key={l.id} className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-line-strong bg-surface px-4 py-2">
            <span className="min-w-0 truncate text-base">{l.name}</span>
            {l.done ? <StatusPill status="OK" className="shrink-0" /> : <span className="shrink-0 text-sm text-ink-2">To do</span>}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-6">
        {left === 0 ? <p role="status" className="rounded-card bg-sunken p-4 text-center text-ink-2">Everything on this booking is {phase === "PICKUP" ? "handed over" : "back"}.</p>
          : <Button variant="primary" size="lg" className="w-full" onClick={onScan}><Camera size={22} strokeWidth={1.5} aria-hidden />Scan next item ({left} left)</Button>}
      </div>
    </>
  );
});

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" onClick={onClick} className="mb-3 -ml-2 inline-flex min-h-14 items-center gap-2 self-start rounded-control px-2 text-base text-ink-2"><ArrowLeft size={22} strokeWidth={1.5} aria-hidden />{label}</button>;
}

// ───────────────────────── Scan ─────────────────────────

const ScanView = React.forwardRef<HTMLHeadingElement, { booking: ScanBooking; phase: Phase; onBack: () => void; onTask: (t: HandoverTask) => void }>(function ScanView({ booking, phase, onBack, onTask }, ref) {
  const [state, setState] = React.useState<ScanState>("idle");
  const [reason, setReason] = React.useState<string>();
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const inflight = React.useRef(false);
  const stateRef = React.useRef<ScanState>("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = (s: ScanState) => { stateRef.current = s; setState(s); };

  // One check at a time. Anything typed is always checked; only the camera waits out the "not a match" pause.
  const check = React.useCallback(async (raw: string) => {
    if (inflight.current || !raw.trim()) return;
    inflight.current = true; setBusy(true);
    clearTimeout(timer.current);
    const r = await scanItemAction({ bookingId: booking.id, phase, code: raw }).catch(() => ({ ok: false as const, code: "UNKNOWN_LABEL" as const, message: "We could not check that. Check your connection and try again." }));
    inflight.current = false; setBusy(false);
    if (r.ok) { setReason(undefined); show("match"); timer.current = setTimeout(() => onTask(r.task), 450); return; }
    setReason(r.message); show("mismatch");
    timer.current = setTimeout(() => show("idle"), 2200);
  }, [booking.id, phase, onTask]);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  const fromCamera = React.useCallback((code: string) => { if (stateRef.current === "idle") void check(code); }, [check]);
  const { videoRef, status } = useQrScanner(true, fromCamera);

  return (
    <>
      <BackButton onClick={onBack} label={booking.renterName} />
      <Heading ref={ref}>Scan the item&apos;s label</Heading>
      <div className="mt-4">
        <ScanViewfinder state={state} reason={reason}>
          <video ref={videoRef} playsInline muted aria-label="Camera view" className={cn("absolute inset-0 size-full object-cover", status !== "scanning" && "hidden")} />
          {status !== "scanning" && <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-ink-2">{status === "denied" ? "Camera access is off. Type the code instead." : status === "starting" ? "Starting camera..." : "No camera here. Type the code instead."}</div>}
        </ScanViewfinder>
      </div>
      <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); void check(code); }}>
        <label htmlFor="code" className="text-sm font-medium text-ink-2">Or type the code printed under the QR</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="SS-XXXXXXXXXX"
          className="min-h-14 w-full rounded-control border border-line-strong bg-sunken px-4 font-mono text-base text-ink placeholder:text-ink-3" />
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!code.trim()}>Check code</Button>
      </form>
    </>
  );
});

// ───────────────────────── Item: checklist, photos, condition ─────────────────────────

const STEPS = ["Components", "Photos", "Condition"] as const;

const ItemFlow = React.forwardRef<HTMLHeadingElement, { task: HandoverTask; onBack: () => void; onDone: (d: Done) => void }>(function ItemFlow({ task, onBack, onDone }, ref) {
  const [step, setStep] = React.useState(0);
  const [checklist, setChecklist] = React.useState<Record<string, ChecklistValue | undefined>>({});
  const [photos, setPhotos] = React.useState<Record<string, { path: string; preview: string } | "uploading" | undefined>>({});
  const [capturing, setCapturing] = React.useState<string | null>(null);
  const [condition, setCondition] = React.useState<Condition>("OK");
  const [notes, setNotes] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [message, setMessage] = React.useState<string>();

  const cs = checklistState(task.components, checklist);
  const shotsDone = task.shots.every((s) => typeof photos[s.key] === "object");
  const needsNotes = condition === "DAMAGED";
  const verb = task.phase === "PICKUP" ? "pickup" : "return";
  // Nothing the server would refuse is offered as a button. A missing component needs Damaged, and Damaged needs a description.
  const conditionBlocked = (cs.missing.length > 0 && condition !== "DAMAGED") || (needsNotes && notes.trim().length < 5);

  async function upload(file: File, shotKey: string) {
    setCapturing(null); setPhotos((p) => ({ ...p, [shotKey]: "uploading" }));
    const body = new FormData();
    body.set("bookingId", task.bookingId); body.set("purpose", task.phase); body.set("itemId", task.itemId); body.set("shot", shotKey); body.set("file", file);
    const res = await fetch("/api/uploads/condition-photo", { method: "POST", body }).catch(() => null);
    const json = res ? await res.json().catch(() => null) : null;
    if (!res?.ok || !json?.ok) { setPhotos((p) => ({ ...p, [shotKey]: undefined })); setMessage(json?.message ?? "That photo did not upload. Try again."); return; }
    setMessage(undefined); setPhotos((p) => ({ ...p, [shotKey]: { path: json.path, preview: URL.createObjectURL(file) } }));
  }

  async function confirm() {
    setBusy(true); setErrors({}); setMessage(undefined);
    const paths = task.shots.map((s) => photos[s.key]).filter((p): p is { path: string; preview: string } => typeof p === "object").map((p) => p.path);
    const r = await confirmHandoverAction({ bookingId: task.bookingId, itemId: task.itemId, phase: task.phase, checklist: checklist as Record<string, ChecklistValue>, photoPaths: paths, condition, notes }).catch(() => ({ ok: false as const, message: "We could not save that. Check your connection and try again.", errors: {} as Record<string, string> }));
    setBusy(false);
    if (!r.ok) { setErrors("errors" in r ? r.errors : {}); return setMessage(r.message); }
    onDone({ phase: task.phase, name: task.name, scannedAt: r.scannedAt, completedBooking: r.completedBooking, lateFeePaise: r.lateFeePaise });
  }

  return (
    <>
      <BackButton onClick={() => (step === 0 ? onBack() : setStep(step - 1))} label={step === 0 ? "Cancel" : STEPS[step - 1]} />
      <p className="text-sm text-ink-2">{task.phase === "PICKUP" ? "Pickup" : "Return"} · <span className="font-mono">{task.serial}</span></p>
      <Heading ref={ref}>{task.name}</Heading>
      <ol className="mt-4 flex gap-2" aria-label="Steps">
        {STEPS.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined} className={cn("flex h-2 flex-1 rounded-full", i <= step ? "bg-iris" : "bg-line-strong")}><span className="sr-only">{s}{i < step ? ", done" : i === step ? ", current" : ""}</span></li>)}
      </ol>
      <h2 className="mt-5 text-lg font-semibold">{step + 1}. {STEPS[step]}</h2>

      {step === 0 && (
        <>
          <p className="mt-1 text-ink-2">Check each one is here. Anything missing, report it.</p>
          <ul className="mt-4 space-y-2">
            {task.components.map((c) => {
              const v = checklist[c];
              return (
                <li key={c} className="flex gap-2">
                  <button type="button" role="checkbox" aria-checked={v === "present"} onClick={() => setChecklist((s) => ({ ...s, [c]: v === "present" ? undefined : "present" }))}
                    className={cn("flex min-h-14 flex-1 items-center gap-3 rounded-card border px-3 text-left text-base", v === "present" ? "border-mint bg-surface" : v === "missing" ? "border-coral bg-surface" : "border-line-strong bg-surface")}>
                    <motion.span animate={{ scale: v ? 1 : 0.9 }} transition={spring} className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border-2", v === "present" ? "border-mint bg-mint text-iris-on" : v === "missing" ? "border-coral bg-coral text-iris-on" : "border-line-strong")}>
                      {v === "present" && <Check size={18} strokeWidth={2.5} aria-hidden />}{v === "missing" && <AlertTriangle size={16} strokeWidth={2} aria-hidden />}
                    </motion.span>
                    <span className="min-w-0 flex-1">{c}{v === "missing" && <span className="block text-sm text-coral">Reported missing</span>}</span>
                  </button>
                  <button type="button" onClick={() => setChecklist((s) => ({ ...s, [c]: v === "missing" ? undefined : "missing" }))} aria-pressed={v === "missing"} aria-label={`${v === "missing" ? "Undo missing for" : "Report missing:"} ${c}`}
                    className={cn("min-h-14 min-w-[84px] rounded-control border px-3 text-sm font-medium", v === "missing" ? "border-coral text-coral" : "border-line-strong text-ink-2")}>{v === "missing" ? "Undo" : "Missing"}</button>
                </li>
              );
            })}
          </ul>
          <Footer>
            {!cs.complete && <p role="status" className="mb-3 text-center text-ink-2">{cs.unchecked.length} still to check</p>}
            <Button variant="primary" size="lg" className="w-full" disabled={!cs.complete} onClick={() => setStep(1)}>Next: photos</Button>
          </Footer>
        </>
      )}

      {step === 1 && (
        <>
          <p className="mt-1 text-ink-2">Four photos, framed in the outline, so before and after line up.</p>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {task.shots.map((s) => {
              const p = photos[s.key];
              return (
                <li key={s.key}>
                  <button type="button" onClick={() => setCapturing(s.key)} disabled={p === "uploading"} aria-label={`${typeof p === "object" ? "Retake" : "Take"} ${s.label.toLowerCase()} photo`}
                    className={cn("relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-card border bg-sunken text-ink-2", typeof p === "object" ? "border-mint" : "border-line-strong")}>
                    {typeof p === "object" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.preview} alt={`${s.label} photo`} className="size-full object-cover" />
                    ) : p === "uploading" ? <span>Uploading...</span> : <><span className="absolute inset-0 text-ink-3"><PhotoGuideOverlay shot={s.key} label="" /></span><ImagePlus size={28} strokeWidth={1.5} aria-hidden className="relative" /></>}
                    <span className="absolute bottom-2 left-2 rounded-chip bg-surface/90 px-2 py-1 text-sm font-medium text-ink">{s.label}{typeof p === "object" ? " · done" : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {message && <p role="alert" className="mt-3 text-coral">{message}</p>}
          <Footer>
            {!shotsDone && <p role="status" className="mb-3 text-center text-ink-2">{task.shots.filter((s) => typeof photos[s.key] !== "object").length} photos to go</p>}
            <Button variant="primary" size="lg" className="w-full" disabled={!shotsDone} onClick={() => setStep(2)}>Next: condition</Button>
          </Footer>
        </>
      )}

      {step === 2 && (
        <>
          {task.pickupNote && <p className="mt-1 rounded-control bg-sunken px-3 py-2 text-sm text-ink-2">At pickup: {task.pickupNote.condition === "OK" ? "good condition" : "noted as damaged"}{task.pickupNote.notes ? ` · ${task.pickupNote.notes}` : ""}</p>}
          <div role="radiogroup" aria-label="Condition" className="mt-4 grid grid-cols-2 gap-3">
            {([["OK", "Good condition", CheckCircle2, "mint"], ["DAMAGED", "Damaged", AlertTriangle, "coral"]] as const).map(([v, label, Icon, tone]) => (
              <button key={v} type="button" role="radio" aria-checked={condition === v} onClick={() => setCondition(v)}
                className={cn("flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-card border-2 text-base font-semibold", condition === v ? "bg-surface" : "border-line-strong text-ink-2")} style={condition === v ? { borderColor: `var(--${tone})`, color: `var(--${tone})` } : undefined}>
                <Icon size={28} strokeWidth={1.5} aria-hidden />{label}
              </button>
            ))}
          </div>
          {cs.missing.length > 0 && condition !== "DAMAGED" && <p role="alert" className="mt-3 text-coral">A missing component means this item needs to be marked as damaged.</p>}
          <label htmlFor="notes" className="mt-5 block text-sm font-medium text-ink-2">{needsNotes ? "What do you see? (needed)" : "Notes (optional)"}</label>
          <textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={500} aria-invalid={!!errors.notes || undefined}
            className="mt-1.5 w-full rounded-control border border-line-strong bg-sunken px-4 py-3 text-base text-ink" placeholder={needsNotes ? "For example: deep scratch on the front element" : ""} />
          {errors.notes && <p role="alert" className="mt-1 text-coral">{errors.notes}</p>}
          {message && <p role="alert" className="mt-3 text-coral">{message}</p>}
          <Footer>
            <Button variant="primary" size="lg" className="w-full" loading={busy} disabled={conditionBlocked} onClick={confirm}>Confirm {verb}</Button>
          </Footer>
        </>
      )}

      {capturing && <PhotoCapture shot={task.shots.find((s) => s.key === capturing)!} onCancel={() => setCapturing(null)} onCapture={(f) => upload(f, capturing)} />}
    </>
  );
});

const Footer = ({ children }: { children: React.ReactNode }) => <div className="mt-auto pt-6">{children}</div>;

// ───────────────────────── Done ─────────────────────────

const DoneView = React.forwardRef<HTMLHeadingElement, { done: Done; onNext: () => void; onHome: () => void }>(function DoneView({ done, onNext, onHome }, ref) {
  const verb = done.phase === "PICKUP" ? "Pickup" : "Return";
  const calmSpring = useSpring();
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={calmSpring} className="flex size-24 items-center justify-center rounded-full text-mint" style={{ background: "color-mix(in srgb, var(--mint) 14%, transparent)" }}><PackageCheck size={48} strokeWidth={1.5} aria-hidden /></motion.div>
        <Heading ref={ref}>{verb} recorded</Heading>
        <p className="mt-2 text-lg">{done.name}</p>
        <p className="mt-1 text-ink-2">{IST.format(new Date(done.scannedAt))}</p>
        {done.phase === "RETURN" && done.lateFeePaise > 0 && <p role="status" className="mt-4 flex items-center gap-2 text-coral"><AlertTriangle size={18} strokeWidth={1.5} aria-hidden />Late fee so far {formatInr(done.lateFeePaise)}</p>}
        {done.completedBooking && <p role="status" className="mt-4 text-ink-2">That was the last item. {verb === "Pickup" ? "The booking is now out on a shoot." : "The house will inspect it next."}</p>}
      </div>
      <div className="space-y-3 pt-6">
        <Button variant="primary" size="lg" className="w-full" onClick={onNext}>{done.completedBooking ? "Back to jobs" : "Scan next item"}</Button>
        {!done.completedBooking && <Button size="lg" className="w-full" onClick={onHome}><RotateCcw size={20} strokeWidth={1.5} aria-hidden />Back to jobs</Button>}
      </div>
    </div>
  );
});
