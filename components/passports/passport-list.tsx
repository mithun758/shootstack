"use client";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { EmptyState } from "@/components/ui/data";
import { StatusPill } from "@/components/ui/status-pill";
import { PageHeader } from "@/components/shell/house-shell";
import { CATEGORY_LABEL } from "@/lib/validation/item";
import { relativeWithClock } from "@/lib/domain/time";

interface Row { id: string; name: string; serial: string; category: string; status: string; entries: number; defects: number; lastAt: string | null; lastReturnCondition: "OK" | "DAMAGED" | null }

export function PassportList({ items }: { items: Row[] }) {
  return (
    <>
      <PageHeader title="Passports" subtitle="Every handover and defect for each item, by serial. Entries are never edited or deleted." />
      {items.length === 0 ? <EmptyState icon={<ScrollText size={32} strokeWidth={1.5} />} title="No items yet" body="Add items to your catalogue and their passports start here." /> : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={`/passports/${i.id}`} className="flex h-full flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-elevated">
                <span><span className="block text-xs text-ink-2">{CATEGORY_LABEL[i.category as keyof typeof CATEGORY_LABEL] ?? i.category}</span><span className="block font-heading text-base font-semibold">{i.name}</span><span className="block font-mono text-xs text-ink-2">{i.serial}</span></span>
                <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
                  <span>{i.entries === 0 ? "No history yet" : `${i.entries} ${i.entries === 1 ? "entry" : "entries"}${i.defects ? ` · ${i.defects} ${i.defects === 1 ? "defect" : "defects"}` : ""}${i.lastAt ? ` · ${relativeWithClock(new Date(i.lastAt)).replace(/ · .*/, "")}` : ""}`}</span>
                  {i.lastReturnCondition && <span className="flex items-center gap-1.5">Last return <StatusPill status={i.lastReturnCondition} /></span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
