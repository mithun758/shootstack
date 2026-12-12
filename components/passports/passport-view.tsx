"use client";
import * as React from "react";
import { motion } from "motion/react";
import { duration, ease } from "@/components/motion/presets";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Modal } from "@/components/ui/overlays";
import { GearImage } from "@/components/ui/gear-image";
import type { ResolvedImage } from "@/lib/gear-image";
import { PassportCard } from "@/components/ui/gear";
import { StatusPill } from "@/components/ui/status-pill";
import { BeforeAfter } from "@/components/inspections/photos";
import { formatInr } from "@/lib/domain/money";
import { IST } from "@/lib/domain/time";
import type { PassportEntryView } from "@/lib/db/passports";

export function PassportView({ item, entries, image = null }: { item: { id: string; name: string; serial: string; category: string }; entries: PassportEntryView[]; image?: ResolvedImage | null }) {
  const [pair, setPair] = React.useState<string | null>(null);
  const handovers = entries.filter((e) => e.kind === "HANDOVER");
  const rows = handovers.map((e) => ({ id: e.id, date: IST.format(new Date(e.at)).split(",")[0], kind: e.phase === "RETURN" ? "Return" : "Pickup", condition: (e.condition ?? "OK") as "OK" | "DAMAGED", who: e.renterName ?? "Renter", thumb: e.photos[0]?.url ?? null }));
  const byCode = (code: string | null) => ({
    before: handovers.find((e) => e.bookingCode === code && e.phase === "PICKUP")?.photos ?? [],
    after: handovers.find((e) => e.bookingCode === code && e.phase === "RETURN")?.photos ?? [],
  });
  const open = pair ? handovers.find((e) => e.id === pair) ?? null : null;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.base, ease: ease.standard }}>
      <Link href="/passports" className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-2 hover:text-ink"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Passports</Link>
      <div className="mb-4"><GearImage item={item} image={image} width={280} framed priority /></div>
      <h1 className="text-2xl md:text-3xl">{item.name}</h1>
      <p className="mt-1 font-mono text-sm text-ink-2">{item.serial}</p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,420px)_1fr]">
        <PassportCard name={item.name} serial={item.serial} entries={rows} onPair={setPair} />
        <section aria-labelledby="tl">
          <h2 id="tl" className="mb-3 font-heading text-lg font-semibold">History</h2>
          {entries.length === 0 ? <p className="rounded-card border border-dashed border-line-strong p-5 text-ink-2">Nothing yet. The first pickup adds the first entry.</p> : (
            <ol className="space-y-3">
              {entries.map((e) => (
                <li key={e.id} className="rounded-card border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{e.kind === "DEFECT" ? "Defect recorded" : e.phase === "RETURN" ? "Returned" : "Picked up"}{e.bookingCode ? <span className="ml-2 font-mono text-xs text-ink-2">{e.bookingCode}</span> : null}</p>
                    {e.kind === "HANDOVER" && e.condition ? <StatusPill status={e.condition} /> : e.kind === "DEFECT" ? <StatusPill status="DAMAGED" /> : null}
                  </div>
                  <p className="mt-1 text-xs text-ink-2">{IST.format(new Date(e.at))}{e.renterName ? ` · ${e.renterName}` : ""}</p>
                  {e.missing.length > 0 && <p className="mt-2 text-sm text-coral">Missing: {e.missing.join(", ")}</p>}
                  {e.kind === "DEFECT" && <p className="mt-2 text-sm">{e.description}{e.deductedPaise !== null ? <span className="tnum text-ink-2"> · {formatInr(e.deductedPaise)} deducted</span> : null}</p>}
                  {e.notes && <p className="mt-2 text-sm text-ink-2">{e.notes}</p>}
                  {e.kind === "HANDOVER" && e.photos.length > 0 && <button type="button" onClick={() => setPair(e.id)} className="mt-2 min-h-11 text-sm font-medium text-iris-text underline-offset-4 hover:underline">Compare before and after</button>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <Modal open={!!open} onOpenChange={(o) => !o && setPair(null)} title={open ? `${open.bookingCode ?? "Handover"} · before and after` : "Before and after"} description={open ? `${item.name}, ${IST.format(new Date(open.at))}` : undefined}>
        {open && <BeforeAfter {...byCode(open.bookingCode)} />}
      </Modal>
    </motion.div>
  );
}
