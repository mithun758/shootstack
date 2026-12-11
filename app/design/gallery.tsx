"use client";
import * as React from "react";
import { toast } from "sonner";
import { Button, MoneyButton, PillLink } from "@/components/ui/button";
import { TextButton, TextLink } from "@/components/ui/text-link";
import { Figure } from "@/components/ui/figure";
import { StatusLabel, STATUS } from "@/components/ui/status-pill";
import { HairList, HairRow } from "@/components/ui/hair";
import { Dot } from "@/components/ui/mono";
import { Input, Textarea, Select, OtpField, DropZone, FileField } from "@/components/ui/inputs";
import { Modal, Drawer, BottomSheet } from "@/components/ui/overlays";
import { DataTable, EmptyState, Skeleton } from "@/components/ui/data";
import { DrawRule, Lines, Reveal } from "@/components/motion/reveal";

const Section = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => (
  <section aria-labelledby={id} className="grid gap-6 border-t border-line py-10 md:grid-cols-[220px_1fr]">
    <h2 id={id} className="mono font-normal tracking-[0.14em] text-fg-muted">{label}</h2>
    <div className="min-w-0 space-y-8">{children}</div>
  </section>
);

const SWATCHES = [["GROUND", "var(--ground)", "#EFEFEE"], ["STAGE", "var(--stage)", "#E4E4E2"], ["INK", "var(--ink)", "#0D0D0F"], ["SECONDARY", "var(--ink-2)", "#43444A"], ["MUTED", "var(--muted)", "#64656C"], ["ACCENT", "var(--accent)", "#2A54F0"]] as const; // colour-ok: labels only

export function Gallery() {
  const [modal, setModal] = React.useState(false);
  const [drawer, setDrawer] = React.useState(false);
  const [sheet, setSheet] = React.useState(false);
  const [paise, setPaise] = React.useState(4_860_000);
  const [loading, setLoading] = React.useState(false);
  const [otp, setOtp] = React.useState("");
  const [replay, setReplay] = React.useState(0);
  const rows = [{ id: "1", code: "SS-4F7K2", renter: "Ananya Rao", dates: "12 to 14 Dec", items: 4, status: "APPROVED" }, { id: "2", code: "SS-9QM31", renter: "Rohan Mehta", dates: "15 to 16 Dec", items: 2, status: "PENDING" }, { id: "3", code: "SS-2TT8A", renter: "Meera Iyer", dates: "09 to 11 Dec", items: 3, status: "OVERDUE" }];

  return (
    <div>
      <Section id="palette" label="01 · Palette">
        <p className="body-copy text-ink-2">Exactly two colours plus one accent. The accent is small type, a dot, a 1px rule, a trace or a focus ring. It is never a fill, except the primary pill&apos;s hover.</p>
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-6">
          {SWATCHES.map(([name, v, hex]) => (
            <div key={name}><div className="h-16 border border-line" style={{ background: v }} /><p className="mono mt-2">{name}</p><p className="mono text-fg-muted">{hex}</p></div>
          ))}
        </div>
        <div className="inv grid gap-4 p-6 md:grid-cols-3">
          <p className="display text-3xl">Inverted ground.</p>
          <p className="body-copy text-fg-muted">Muted, on ink, at 7.0:1.</p>
          <p className="mono text-accent">Accent lift · 7.1:1</p>
        </div>
      </Section>

      <Section id="type" label="02 · Type">
        <p className="display text-[clamp(56px,10vw,160px)] leading-[0.82]">Brief in.</p>
        <p className="display text-[clamp(28px,4vw,56px)]">Display: Archivo 800, tracking -0.045em, tight leading.</p>
        <p className="body-copy text-[17px]">Body: Archivo 400 to 500 at 15 to 17 px, normal tracking, 1.5 line-height, never wider than 62 characters, so a line is easy to hold.</p>
        <p className="mono">Mono label · IBM Plex Mono 11px · uppercase · +0.14em</p>
        <Figure paise={paise} unit="INR · 3 DAYS" />
        <div className="flex flex-wrap gap-3"><Button onClick={() => setPaise((p) => p + 1_240_000)}>Add ₹12,400</Button><Button variant="ghost" onClick={() => setPaise(4_860_000)}>Reset</Button></div>
      </Section>

      <Section id="buttons" label="03 · Pills and links">
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="primary">Start a shoot</Button>
          <Button variant="secondary">See how it works</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">Reject request</Button>
          <Button variant="primary" disabled>Disabled</Button>
          <Button variant="secondary" disabled>Disabled</Button>
          <Button variant="primary" loading={loading} onClick={() => { setLoading(true); window.setTimeout(() => setLoading(false), 1600); }}>{loading ? "Working" : "Load 1.6 s"}</Button>
          <Button variant="primary" size="lg">Large · 56 px</Button>
          <MoneyButton label="Pay" paise={paise} />
          <PillLink variant="secondary" href="/design">As a link</PillLink>
        </div>
        <div className="flex flex-wrap items-center gap-8"><TextLink href="/design">Text link, drawn underline</TextLink><TextButton onClick={() => toast("Swapped.")}>Swap</TextButton></div>
      </Section>

      <Section id="status" label="04 · Status">
        <p className="body-copy text-ink-2">A mono word with a dot. Active is the accent, done is ink, pending is muted. Damage and overdue add the word, never red.</p>
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {Object.keys(STATUS).map((s) => <div key={s} className="flex items-center justify-between border-b border-line py-2"><span className="mono text-fg-muted">{s}</span><StatusLabel status={s} /></div>)}
        </div>
      </Section>

      <Section id="rows" label="05 · Ruled rows">
        <HairList>
          <HairRow label="Serial" value="SN-4F7K2-0191">Sony FX3 Cinema Line</HairRow>
          <HairRow label="Day rate" value="₹6,500">Per day, per item</HairRow>
          <HairRow label="Deposit" value="₹98,750">Held until the item is checked</HairRow>
          <HairRow label="Status" value={<StatusLabel status="HELD" />}>Released after inspection</HairRow>
        </HairList>
        <DataTable columns={[
          { key: "code", header: "ORDER", mono: true, render: (r) => r.code },
          { key: "renter", header: "RENTER", render: (r) => r.renter },
          { key: "dates", header: "DATES", mono: true, render: (r) => r.dates },
          { key: "items", header: "ITEMS", align: "right", render: (r) => r.items },
          { key: "status", header: "STATUS", render: (r) => <StatusLabel status={r.status} /> },
        ]} rows={rows} />
        <DataTable columns={[{ key: "a", header: "ORDER", render: () => "" }, { key: "b", header: "RENTER", render: () => "" }]} rows={[]} loading />
        <EmptyState title="Inbox is clear." body="New booking requests will show up here." />
      </Section>

      <Section id="fields" label="06 · Fields">
        <div className="grid gap-8 md:grid-cols-2">
          <Input label="Full name" placeholder="Ananya Rao" />
          <Input label="Mobile number" hint="We send reminders here" defaultValue="98765 43210" />
          <Input label="Date of birth" error="You need to be 18 or over" defaultValue="2012-01-01" />
          <Select label="Shoot type" defaultValue="product"><option value="product">Product</option><option value="interview">Interview</option></Select>
          <Textarea label="Notes for the house" placeholder="Anything we should know" className="md:col-span-2" />
          <OtpField value={otp} onChange={setOtp} />
          <FileField label="Government ID" name="id" hint="JPEG, PNG or PDF, up to 5 MB" />
        </div>
        <DropZone label="Drop the brief." hint="PDF or text · up to 5 MB" onFiles={() => toast("Got it.")} />
      </Section>

      <Section id="overlays" label="07 · Overlays">
        <div className="flex flex-wrap gap-3"><Button onClick={() => setModal(true)}>Modal</Button><Button onClick={() => setDrawer(true)}>Drawer</Button><Button onClick={() => setSheet(true)}>Bottom sheet</Button><Button onClick={() => toast.success("Approved. Dates are held.")}>Toast</Button></div>
        <Modal open={modal} onOpenChange={setModal} title="Reject this request?" description="SS-4F7K2 · ANANYA RAO"><p className="text-ink-2">Say why, so the renter can fix it.</p><div className="mt-6 flex justify-end gap-3"><Button variant="ghost" onClick={() => setModal(false)}>Cancel</Button><Button variant="danger" onClick={() => setModal(false)}>Reject request</Button></div></Modal>
        <Drawer open={drawer} onOpenChange={setDrawer} title="Add item" description="CATALOGUE"><Input label="Name" /></Drawer>
        <BottomSheet open={sheet} onOpenChange={setSheet} title="Pick a day" description="PICKUP"><p className="text-ink-2">Pickup is 10:00 IST.</p></BottomSheet>
      </Section>

      <Section id="motion" label="08 · Motion">
        <p className="body-copy text-ink-2">Reveal tier: one curve, 0.85 to 1.25 s, lines out of a mask, rules drawing, figures rolling. Interaction tier: 160 to 280 ms. Reduced motion shows the finished page.</p>
        <Button onClick={() => setReplay((n) => n + 1)}>Replay</Button>
        <div key={replay} className="space-y-6">
          <h3 className="display text-[clamp(36px,6vw,88px)]"><Lines lines={["Your brief in.", "A shoot-ready kit out."]} /></h3>
          <DrawRule />
          <DrawRule accent delay={0.2} />
          <Reveal className="mono flex items-center gap-2"><Dot kind="active" /> Reveal, 0.6em up</Reveal>
        </div>
        <div className="space-y-2" aria-hidden><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-1/3" /></div>
      </Section>
    </div>
  );
}
