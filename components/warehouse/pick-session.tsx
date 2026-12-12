"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GearImage } from "@/components/ui/gear-image";
import { Select, Textarea } from "@/components/ui/inputs";
import { useQrScanner } from "@/components/scan/use-scanner";
import { proposeSubstitutionAction, reportProblemAction, scanPickAction, swapSameModelAction } from "@/app/(warehouse)/w/actions";
import type { JobBriefDto, PickOutcome, ScanItemDto } from "@/lib/db/jobs";
import { PROBLEM_LABEL } from "@/lib/db/problem-labels";
import { IST } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

type Line = JobBriefDto["lines"][number];
type Failure = Extract<PickOutcome, { ok: false }>;
type Sheet = { kind: "ok"; item: ScanItemDto; at: string; next: ScanItemDto | null; substituted: boolean } | { kind: "error"; fail: Failure; code: string } | { kind: "problem"; code: string } | { kind: "substitute"; fail: Failure; code: string } | null;
const clock = (iso: string) => IST.format(new Date(iso)).replace(/^\d+ \w+ \d+, /, "").toUpperCase();

const SPRING = { duration: 0.38, ease: [0.16, 1, 0.3, 1] as const };

/** The scan session: a camera with accent corner brackets, a live checklist, and a sheet that answers every scan. */
export function PickSession({ brief }: { brief: JobBriefDto }) {
  const router = useRouter();
  const [lines, setLines] = React.useState<Line[]>(brief.lines);
  React.useEffect(() => setLines(brief.lines), [brief.lines]);
  const [sheet, setSheet] = React.useState<Sheet>(null);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [list, setList] = React.useState(false);
  const inflight = React.useRef(false);
  const done = lines.filter((l) => l.picked).length, total = lines.length;

  const run = React.useCallback(async (raw: string) => {
    const value = raw.trim(); if (!value || inflight.current) return;
    inflight.current = true; setBusy(true);
    const r = await scanPickAction({ jobId: brief.id, code: value }).catch(() => ({ ok: false as const, code: "UNKNOWN_LABEL" as const, message: "We could not check that. Check your connection and try again.", item: null }));
    inflight.current = false; setBusy(false); setCode("");
    if (r.ok) { applyOk(r, false, value); return; }
    setSheet({ kind: "error", fail: r as Failure, code: value });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief.id]);

  function applyOk(r: Extract<PickOutcome, { ok: true }>, substituted: boolean, _value: string) {
    void _value;
    if ("vibrate" in navigator) navigator.vibrate(30);
    setLines((ls) => ls.map((l) => (l.lineId === r.lineId ? { ...l, picked: true, name: r.item.name, image: r.item.image, bin: r.item.bin, pickedAt: r.at } : l)));
    if (r.completed) { toast.success("All picked. The customer is told."); router.replace(`/w/jobs/${brief.id}/done`); return; }
    setSheet({ kind: "ok", item: r.item, at: r.at, next: r.next, substituted });
    router.refresh();
  }

  const onCamera = React.useCallback((c: string) => { if (!sheet) void run(c); }, [sheet, run]);
  const { videoRef, status } = useQrScanner(!sheet, onCamera);

  async function swap(f: Failure, value: string) {
    if (!f.sameModelLineId) return;
    setBusy(true);
    const r = await swapSameModelAction({ jobId: brief.id, code: value, lineId: f.sameModelLineId }).catch(() => ({ ok: false as const, code: "NOT_IN_ORDER" as const, message: "We could not swap that.", item: null }));
    setBusy(false);
    if (r.ok) return applyOk(r, true, value);
    setSheet({ kind: "error", fail: r as Failure, code: value });
  }

  return (
    <div data-pick-session>
      <Link href={`/w/jobs/${brief.id}`} className="mono text-fg-muted">← {brief.code}</Link>
      <h1 className="display mt-3 text-[40px] leading-[0.95]">Scan the shelf.</h1>
      <p className="mono mt-2 text-fg-muted" data-pick-progress aria-live="polite">{done} / {total} SCANNED · {brief.renter.toUpperCase()}</p>

      <div className="relative mt-5 aspect-square w-full border border-line bg-stage" aria-label="Scanner">
        <video ref={videoRef} playsInline muted aria-label="Camera view" className={cn("absolute inset-0 size-full object-cover", status !== "scanning" && "hidden")} />
        {status !== "scanning" && <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-[14px] text-ink-2">{status === "denied" ? "Camera access is off. Type the code instead." : status === "unsupported" ? "This browser cannot scan. Type the code instead." : "Starting the camera…"}</div>}
        {["left-2 top-2 border-l-2 border-t-2", "right-2 top-2 border-r-2 border-t-2", "bottom-2 left-2 border-b-2 border-l-2", "bottom-2 right-2 border-b-2 border-r-2"].map((c) => <span key={c} aria-hidden className={cn("absolute size-9 border-accent", c)} />)}
      </div>
      <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); void run(code); }}>
        <label htmlFor="pick-code" className="mono text-fg-muted">OR TYPE THE CODE UNDER THE QR</label>
        <input id="pick-code" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="SS-XXXXXXXXXX" disabled={!!sheet}
          className="mono min-h-12 w-full border-b border-line-strong bg-transparent text-[16px] normal-case outline-none placeholder:text-fg-muted focus:border-ink" />
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!code.trim() || !!sheet}>Check code</Button>
      </form>

      <section aria-label="Checklist" className="fixed inset-x-0 bottom-14 z-20 border-t border-line bg-canvas" data-checklist>
        <div className="mx-auto max-w-[520px] px-4">
          <button type="button" aria-expanded={list} onClick={() => setList((o) => !o)} className="mono flex min-h-11 w-full items-center justify-between text-ink"><span>CHECKLIST · {done} / {total}</span><span aria-hidden>{list ? "−" : "+"}</span></button>
          {list && <ul className="max-h-[38vh] overflow-y-auto border-t border-line">{lines.map((l) => <li key={l.lineId} data-check={l.lineId} data-picked={l.picked || undefined} className="flex items-center gap-3 border-b border-line py-2"><GearImage item={l} image={l.image} width={40} /><span className="min-w-0 flex-1 truncate text-[14px]">{l.name}</span><span className="mono text-fg-muted">{l.picked ? "✓" : l.bin ?? "—"}</span></li>)}</ul>}
        </div>
      </section>

      <AnimatePresence>
        {sheet && (
          <motion.div key={sheet.kind} role="dialog" aria-label="Scan result" data-sheet={sheet.kind} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={SPRING} className="fixed inset-x-0 bottom-0 z-40 border-t border-ink bg-canvas">
            <div className="mx-auto max-w-[520px] px-4 pb-6 pt-5">
              {sheet.kind === "ok" && (
                <>
                  <div className="flex items-center gap-4"><GearImage item={sheet.item} image={sheet.item.image} width={96} /><div className="min-w-0"><p className="text-[19px] font-medium leading-snug">{sheet.item.name}</p>
                    <p className="mono mt-1 text-ink" data-result-line>{sheet.substituted ? "SWAPPED · " : ""}PICKED · {clock(sheet.at)}{sheet.item.bin ? ` · BIN ${sheet.item.bin} CLEARED` : ""}</p></div></div>
                  <p className="mono mt-4 text-fg-muted" data-next>{sheet.next ? `NEXT · SCAN ${sheet.next.name.toUpperCase()}${sheet.next.bin ? ` · BIN ${sheet.next.bin}` : ""}` : "NEXT · NOTHING LEFT"}</p>
                  <Button variant="primary" size="lg" className="mt-4 w-full" onClick={() => setSheet(null)} autoFocus>Scan next</Button>
                </>
              )}
              {sheet.kind === "error" && (
                <>
                  <p className="mono text-accent">{sheet.fail.code.replace(/_/g, " ")}</p>
                  <div className="mt-2 flex items-center gap-4">{sheet.fail.item && <GearImage item={sheet.fail.item} image={sheet.fail.item.image} width={72} />}<p className="text-[18px] font-medium leading-snug" data-error-message>{sheet.fail.message}</p></div>
                  <div className="mt-5 flex flex-col gap-2">
                    <Button variant="primary" size="lg" onClick={() => setSheet(null)} autoFocus>Scan again</Button>
                    {sheet.fail.sameModelLineId && <Button variant="secondary" loading={busy} onClick={() => swap(sheet.fail, sheet.code)}>Use this unit instead</Button>}
                    {sheet.fail.canPropose && <button type="button" onClick={() => setSheet({ kind: "substitute", fail: sheet.fail, code: sheet.code })} className="link-draw mono min-h-11 self-start text-ink">SUBSTITUTE ITEM</button>}
                    <button type="button" onClick={() => setSheet({ kind: "problem", code: sheet.code })} className="link-draw mono min-h-11 self-start text-ink">REPORT A PROBLEM</button>
                  </div>
                </>
              )}
              {sheet.kind === "substitute" && <SubstituteForm jobId={brief.id} fail={sheet.fail} code={sheet.code} lines={lines.filter((l) => !l.picked && !l.substitution)} onClose={() => setSheet(null)} />}
              {sheet.kind === "problem" && <ProblemForm jobId={brief.id} lines={lines.filter((l) => !l.picked)} onClose={() => setSheet(null)} onBlocked={() => router.replace(`/w/jobs/${brief.id}`)} />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SubstituteForm({ jobId, fail, code, lines, onClose }: { jobId: string; fail: Failure; code: string; lines: Line[]; onClose: () => void }) {
  const [line, setLine] = React.useState(lines.find((l) => l.category === fail.item?.category)?.lineId ?? lines[0]?.lineId ?? "");
  const [busy, setBusy] = React.useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await proposeSubstitutionAction({ jobId, code, lineId: line }).catch(() => ({ ok: false as const, message: "We could not send that." }));
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    toast.success("Sent to the house. The customer is asked after it approves."); onClose();
  }
  return (
    <form onSubmit={go} className="space-y-3" data-substitute-form>
      <p className="mono text-accent">SUBSTITUTE ITEM</p>
      <p className="text-[16px]">Offer <strong>{fail.item?.name ?? "this unit"}</strong> in place of:</p>
      <Select label="Replaces" value={line} onChange={(e) => setLine(e.target.value)}>{lines.map((l) => <option key={l.lineId} value={l.lineId}>{l.name}</option>)}</Select>
      <p className="mono text-fg-muted">THE HOUSE APPROVES FIRST. THE CUSTOMER SEES THE PRICE AND DEPOSIT DIFFERENCE AND MUST ACCEPT.</p>
      <div className="flex gap-3"><Button type="submit" variant="primary" loading={busy} disabled={!line}>Send for approval</Button><Button type="button" onClick={onClose}>Cancel</Button></div>
    </form>
  );
}

function ProblemForm({ jobId, lines, onClose, onBlocked }: { jobId: string; lines: Line[]; onClose: () => void; onBlocked: () => void }) {
  const [kind, setKind] = React.useState<keyof typeof PROBLEM_LABEL>("MISSING");
  const [line, setLine] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await reportProblemAction({ jobId, lineId: line || undefined, kind, note }).catch(() => ({ ok: false as const, message: "We could not send that." }));
    setBusy(false);
    if (!r.ok) return toast.error(r.message);
    toast.success("Reported. The house has been told and this job is on hold."); onBlocked();
  }
  return (
    <form onSubmit={go} className="space-y-3" data-problem-form>
      <p className="mono text-accent">REPORT A PROBLEM</p>
      <Select label="What is wrong" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>{Object.entries(PROBLEM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      <Select label="Which item" value={line} onChange={(e) => setLine(e.target.value)}><option value="">The whole order</option>{lines.map((l) => <option key={l.lineId} value={l.lineId}>{l.name}</option>)}</Select>
      <Textarea label="Add a note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="mono text-fg-muted">THIS BLOCKS THE JOB UNTIL THE HOUSE LOOKS.</p>
      <div className="flex gap-3"><Button type="submit" variant="primary" loading={busy}>Report and block</Button><Button type="button" onClick={onClose}>Cancel</Button></div>
    </form>
  );
}
