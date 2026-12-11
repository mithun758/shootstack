"use client";
import * as React from "react";
import { toast } from "sonner";
import { Plus, PackageOpen } from "lucide-react";
import { Button, MoneyButton } from "@/components/ui/button";
import { Odometer } from "@/components/ui/odometer";
import { StatusPill, STATUS } from "@/components/ui/status-pill";
import { Input, OtpField, DropZone } from "@/components/ui/inputs";
import { Modal, Drawer, BottomSheet } from "@/components/ui/overlays";
import { DataTable, EmptyState, Skeleton } from "@/components/ui/data";
import { BookingStepper, DepositRing, NowShootingBar } from "@/components/ui/booking";
import { GearCard, PassportCard, ComparisonSlider } from "@/components/ui/gear";
import { DateRangePicker, type Range } from "@/components/ui/date-range";
import { ScanViewfinder, PhotoGuideOverlay, type ScanState } from "@/components/ui/scan";
import { CommandPalette } from "@/components/ui/command-palette";
import { BookingLocked } from "@/components/moments/booking-locked";
import { DepositReleased } from "@/components/moments/deposit-released";
import { BriefScan, useKitReveal } from "@/components/moments/kit-reveal";
import { motion } from "motion/react";
import { spring } from "@/components/motion/presets";
import { kitSummary } from "@/lib/domain/pricing";
import { formatInr } from "@/lib/domain/money";

const DEMO_KIT = [{ id: "a", name: "Sony FX3 Cinema Line", dayRatePaise: 650000, depositPaise: 9875000 }, { id: "b", name: "Sony 24-70mm GM II", dayRatePaise: 280000, depositPaise: 5375000 }, { id: "c", name: "Aputure 300d II", dayRatePaise: 220000, depositPaise: 2625000 }, { id: "d", name: "DJI RS 3 Pro", dayRatePaise: 180000, depositPaise: 2050000 }];

/** Each signature moment, replayable on demand. In the app they play once, the first time they are seen. */
function Moments({ theme }: { theme: string }) {
  const [n, setN] = React.useState(1);
  const reveal = useKitReveal(`design-${theme}`, DEMO_KIT.length, { force: n });
  const lines = reveal.phase === "scan" ? [] : DEMO_KIT;
  const sum = kitSummary(lines, 2);
  const replay = <Button onClick={() => setN((x) => x + 1)}>Replay all</Button>;
  return (
    <Section title="Signature moments">
      <p className="text-ink-2">Short films, in Motion. With reduced motion on, each shows its finished state with a 120 ms fade.</p>
      <Row>{replay}</Row>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-card border border-line p-4"><h3 className="font-heading text-base font-semibold">1 · Kit Reveal</h3>
          <BriefScan label="Product shoot brief" notes="Two day product shoot in Indiranagar" active={reveal.phase === "scan"} />
          <ul className="space-y-2">{DEMO_KIT.map((k, i) => <motion.li key={`${k.id}-${n}`} initial={false} animate={{ opacity: reveal.phase === "scan" ? 0 : 1, y: reveal.phase === "scan" ? 16 : 0 }} transition={{ ...spring, delay: reveal.phase === "deal" ? reveal.delay(i) : 0 }} className="flex justify-between rounded-card border border-line bg-surface p-3 text-sm"><span>{k.name}</span><span className="tnum text-ink-2">{formatInr(k.dayRatePaise)} / day</span></motion.li>)}</ul>
          <p className="flex justify-between border-t border-line pt-2 text-sm"><span className="text-ink-2">Total due</span><span className="font-semibold"><Odometer paise={(sum.totalPaise ?? 0)} /></span></p></div>
        <div className="space-y-3 rounded-card border border-line p-4"><h3 className="font-heading text-base font-semibold">2 · Booking Locked</h3>
          <BookingLocked bookingId={`design-${theme}`} code="SS-4F7K2" pickupAt="2026-12-14T04:30:00Z" returnAt="2026-12-18T04:30:00Z" force={n} /></div>
        <div className="space-y-3 rounded-card border border-line p-4"><h3 className="font-heading text-base font-semibold">4 · Deposit Released</h3>
          <DepositReleased bookingId={`design-clean-${theme}`} heldPaise={2500000} deductedPaise={0} refundedPaise={2500000} force={n} />
          <hr className="border-line" />
          <DepositReleased bookingId={`design-split-${theme}`} heldPaise={2500000} deductedPaise={200000} refundedPaise={2300000} force={n} deductions={[{ name: "Sony 24-70mm GM II", description: "Scratch across the front element", amountPaise: 200000 }]} /></div>
        <div className="space-y-3 rounded-card border border-line p-4"><h3 className="font-heading text-base font-semibold">3 · Handover Scan and 5 · Gear Passport Flip</h3><p className="text-sm text-ink-2">Both are shown above, under Scan mode and Gear. Use Match and Mismatch to see the corners snap, or the shake.</p></div>
      </div>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-t border-line pt-8" aria-label={title}>
      <h2 className="text-xl">{title}</h2>
      {children}
    </section>
  );
}
const Row = ({ label, children }: { label?: string; children: React.ReactNode }) => (
  <div className="space-y-2">{label && <p className="text-xs uppercase tracking-wide text-ink-2">{label}</p>}<div className="flex flex-wrap items-start gap-3">{children}</div></div>
);

const rows = [
  { id: "1", item: "Sony FX3", serial: "CAM-1000", rate: 650000, status: "AVAILABLE" },
  { id: "2", item: "Sony 24-70mm GM II", serial: "LEN-1002", rate: 280000, status: "OUT" },
  { id: "3", item: "Aputure 300d II", serial: "LIG-1010", rate: 220000, status: "UNDER_REPAIR" },
];

export function Gallery({ theme }: { theme: "dark" | "light" }) {
  const [amount, setAmount] = React.useState(12500000);
  const [otp, setOtp] = React.useState("48");
  const [range, setRange] = React.useState<Range>({});
  const [scan, setScan] = React.useState<ScanState>("idle");
  const [modal, setModal] = React.useState(false), [drawer, setDrawer] = React.useState(false), [sheet, setSheet] = React.useState(false);
  const [palette, setPalette] = React.useState(false);
  const [step, setStep] = React.useState(1);
  const [status, setStatus] = React.useState("HELD");
  const [loading, setLoading] = React.useState(false);
  const today = new Date();
  const unavailable = React.useMemo(() => {
    const s = new Set<string>();
    for (let i = 8; i < 12; i++) { const d = new Date(today.getFullYear(), today.getMonth(), i); s.add(d.toLocaleDateString("en-CA")); }
    return s;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div data-theme={theme} className="bg-canvas text-ink">
      <div className="mx-auto max-w-[1100px] space-y-10 px-4 py-10 md:px-6">
        <header>
          <p className="text-xs uppercase tracking-wide text-ink-2">Design system · {theme} theme</p>
          <h1 className="text-2xl md:text-3xl">Components in every state</h1>
          <p className="mt-1 text-ink-2">Development only. One Iris button per screen: the extras below show states, not layouts.</p>
        </header>

        <Section title="Buttons">
          <Row label="States">
            <Button variant="primary">Default</Button>
            <Button variant="primary" className="bg-iris-hover" data-axe-skip="brief-hover-contrast-4.26">Hover</Button>
            <Button variant="primary" className="bg-iris-pressed scale-[0.98]">Pressed</Button>
            <Button variant="primary" className="shadow-[var(--focus-ring)]">Focus</Button>
            <Button variant="primary" loading>Saving</Button>
            <Button variant="primary" disabled>Disabled</Button>
          </Row>
          <Row label="Variants (secondary, ghost, danger)">
            <Button>Secondary</Button><Button variant="ghost">Ghost</Button><Button variant="danger">Reject</Button>
            <Button size="lg"><Plus size={20} strokeWidth={1.5} />Scan size, 56 px</Button>
          </Row>
          <Row label="Money button and odometer">
            <MoneyButton label="Fund shoot" paise={amount} />
            <Button onClick={() => setAmount((a) => a + 187500)}>Add ₹1,875</Button>
            <Button variant="ghost" onClick={() => setAmount(12500000)}>Reset</Button>
            <p className="w-full text-3xl font-heading font-semibold"><Odometer paise={amount} /></p>
          </Row>
        </Section>

        <Section title="Status pills">
          <Row label="All statuses, icon plus label">{Object.keys(STATUS).map((s) => <StatusPill key={s} status={s} />)}</Row>
          <Row label="Cross-fade on change"><StatusPill status={status} />
            <Button onClick={() => setStatus((s) => (s === "HELD" ? "RELEASED" : s === "RELEASED" ? "OVERDUE" : "HELD"))}>Cycle</Button></Row>
        </Section>

        <Section title="Inputs">
          <div className="grid gap-4 md:grid-cols-3">
            <Input label="Instagram handle" placeholder="@yourhandle" hint="We use this to verify you" />
            <Input label="Phone number" defaultValue="98" error="Enter a 10 digit number" />
            <Input label="Locked" disabled defaultValue="Not editable" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <OtpField value={otp} onChange={setOtp} />
            <OtpField value="123456" onChange={() => {}} error="That code did not match. Try again." />
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <DropZone label="Upload your ID" onFiles={() => toast("File received")} />
            <DropZone label="Uploading" state="loading" onFiles={() => {}} />
            <DropZone label="Government ID" error="That file is too large. Try one under 5 MB." onFiles={() => {}} />
          </div>
        </Section>

        <Section title="Dates and progress">
          <Row><DateRangePicker value={range} onChange={setRange} unavailable={unavailable} />
            <div className="min-w-60 space-y-4"><BookingStepper steps={["Brief", "Kit", "Dates and funding"]} current={step} />
              <div className="flex gap-2"><Button onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Button><Button onClick={() => setStep((s) => Math.min(3, s + 1))}>Next</Button></div></div></Row>
        </Section>

        <Section title="Gear">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <GearCard id={`${theme}-1`} name="Sony FX3 Cinema Line" category="Camera" dayRatePaise={650000} depositPaise={9875000} status="AVAILABLE" tint="var(--sky)" />
            <GearCard id={`${theme}-2`} name="Aputure 300d II" category="Lighting" dayRatePaise={220000} depositPaise={2625000} status="OUT" tint="var(--amber)" />
            <GearCard id={`${theme}-3`} name="DJI RS 3 Pro" category="Gimbal" dayRatePaise={180000} depositPaise={2050000} status="UNDER_REPAIR" tint="var(--slate)" />
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <PassportCard name="Sony FX3 Cinema Line" serial="CAM-1000" entries={[{ id: "a", date: "3 Dec 2026", kind: "Return", condition: "OK", who: "Ananya R." }, { id: "b", date: "28 Nov 2026", kind: "Pickup", condition: "OK", who: "Ananya R." }, { id: "c", date: "9 Nov 2026", kind: "Return", condition: "DAMAGED", who: "Rohan M." }]} onPair={() => toast("Opening before and after")} />
            <ComparisonSlider before={<div className="flex size-full items-center justify-center bg-elevated text-ink-2">Before pickup</div>} after={<div className="flex size-full items-center justify-center bg-surface text-ink-2">After return</div>} />
          </div>
        </Section>

        <Section title="Deposits and rental bar">
          <Row label="Held, released, partly deducted">
            <DepositRing heldPaise={2500000} totalPaise={2500000} />
            <DepositRing heldPaise={0} totalPaise={2500000} />
            <DepositRing heldPaise={2300000} deductedPaise={200000} totalPaise={2500000} />
          </Row>
          <div className="space-y-3">
            <NowShootingBar title="Product shoot · 4 items" status="ontime" dueLabel="Due 14 Dec, 6:00 pm" depositPaise={2500000} />
            <NowShootingBar title="Product shoot · 4 items" status="due" dueLabel="Due in 4h · 6:00 pm" depositPaise={2500000} />
            <NowShootingBar title="Product shoot · 4 items" status="overdue" dueLabel="2h ago · 6:00 pm" depositPaise={2500000} />
          </div>
        </Section>

        <Section title="Data">
          <DataTable columns={[
            { key: "i", header: "Item", render: (r: typeof rows[number]) => r.item },
            { key: "s", header: "Serial", mono: true, render: (r) => r.serial },
            { key: "r", header: "Day rate", align: "right", render: (r) => formatInr(r.rate) },
            { key: "st", header: "Status", render: (r) => <StatusPill status={r.status} /> },
          ]} rows={rows} onRowClick={(r) => toast(`${r.item} selected`)} />
          <div className="grid gap-4 md:grid-cols-2">
            <DataTable columns={[{ key: "a", header: "Item", render: () => null }, { key: "b", header: "Rate", render: () => null }]} rows={[]} loading />
            <EmptyState icon={<PackageOpen size={32} strokeWidth={1.5} />} title="No items yet" body="Add your first item to start taking bookings." action={<Button>Add item</Button>} />
          </div>
          <Row label="Skeletons"><Skeleton className="h-24 w-48" /><Skeleton className="h-6 w-64" /><Skeleton className="size-12 rounded-full" /></Row>
        </Section>

        <Section title="Overlays and feedback">
          <Row>
            <Button onClick={() => setModal(true)}>Modal</Button><Button onClick={() => setDrawer(true)}>Drawer</Button><Button onClick={() => setSheet(true)}>Bottom sheet</Button>
            <Button onClick={() => setPalette(true)}>Command palette (⌘K)</Button>
            <Button onClick={() => toast.success("Deposit released")}>Success toast</Button>
            <Button onClick={() => toast.error("That item was just booked for overlapping dates")}>Error toast</Button>
            <Button loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1500); }}>Load 1.5 s</Button>
          </Row>
          <Modal open={modal} onOpenChange={setModal} title="Reject this request?" description="Tell the creator why. They will see your note."><Input label="Reason" placeholder="Item is booked for another shoot" /><div className="mt-4 flex justify-end gap-2"><Button onClick={() => setModal(false)}>Cancel</Button><Button variant="danger" onClick={() => setModal(false)}>Reject</Button></div></Modal>
          <Drawer open={drawer} onOpenChange={setDrawer} title="Add item" description="Details appear on the QR label."><div className="space-y-4"><Input label="Name" /><Input label="Serial" /></div></Drawer>
          <BottomSheet open={sheet} onOpenChange={setSheet} title="Filter items"><p className="text-ink-2">Choose a category.</p></BottomSheet>
          <CommandPalette open={palette} onOpenChange={setPalette} items={[{ id: "t", label: "Go to Today", hint: "G T", onSelect: () => toast("Today") }, { id: "i", label: "Go to Inbox", hint: "G I", onSelect: () => toast("Inbox") }, { id: "c", label: "Open catalogue", onSelect: () => toast("Catalogue") }]} />
        </Section>

        <Moments theme={theme} />

        <Section title="Scan mode">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <ScanViewfinder state={scan} reason="That is a different item to this booking">
                <div className="absolute inset-0 flex items-center justify-center text-ink-2">Camera preview</div>
              </ScanViewfinder>
              <div className="flex gap-2"><Button size="lg" onClick={() => setScan("idle")}>Idle</Button><Button size="lg" onClick={() => setScan("match")}>Match</Button><Button size="lg" onClick={() => setScan("mismatch")}>Mismatch</Button></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {["front", "back", "mount", "screen"].map((s) => (<div key={s} className="relative aspect-square rounded-card border border-line bg-sunken"><PhotoGuideOverlay shot={s} /></div>))}
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
