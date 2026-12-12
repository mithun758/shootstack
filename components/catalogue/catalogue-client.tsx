"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { LayoutGrid, PackageOpen, Plus, QrCode, Search, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, EmptyState } from "@/components/ui/data";
import { GearCard } from "@/components/ui/gear";
import { StatusPill } from "@/components/ui/status-pill";
import { PageHeader } from "@/components/shell/house-shell";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/validation/item";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { formatInr } from "@/lib/domain/money";
import { cn } from "@/lib/utils";
import { ItemDrawer } from "./item-drawer";
import { QrLabelModal } from "./qr-label-modal";
import type { ItemDTO, PhotoUrls } from "./types";

const deposit = (i: ItemDTO) => itemDepositPaise({ type: i.depositType, amount: i.depositAmount }, i.valuePaise);
const TINT: Record<string, string> = { CAMERA: "var(--sky)", LENS: "var(--primary)", LIGHTING: "var(--amber)", GIMBAL: "var(--mint)", AUDIO: "var(--coral)" };

export function CatalogueClient({ items, photoUrls, canCheckLicence = true }: { items: ItemDTO[]; photoUrls: PhotoUrls; canCheckLicence?: boolean }) {
  const [view, setView] = React.useState<"grid" | "table">("grid");
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState<string | null>(null);
  const [drawer, setDrawer] = React.useState<{ open: boolean; itemId: string | null; session: number }>({ open: false, itemId: null, session: 0 });
  const [qrItem, setQrItem] = React.useState<ItemDTO | null>(null);
  const params = useSearchParams();
  React.useEffect(() => { if (params.get("add") === "1") setDrawer((d) => ({ open: true, itemId: null, session: d.session + 1 })); }, [params]);

  React.useEffect(() => {
    const saved = localStorage.getItem("catalogue-view");
    if (saved === "grid" || saved === "table") setView(saved);
  }, []);
  const chooseView = (v: "grid" | "table") => { setView(v); localStorage.setItem("catalogue-view", v); };

  const filtered = items.filter((i) => (!cat || i.category === cat) && (`${i.name} ${i.serial}`.toLowerCase().includes(q.trim().toLowerCase())));
  const open = (itemId: string | null) => setDrawer((d) => ({ open: true, itemId, session: d.session + 1 }));
  const editing = drawer.itemId ? items.find((i) => i.id === drawer.itemId) ?? null : null;
  const thumb = (i: ItemDTO) => (i.images.find((x) => x.status === "APPROVED" && x.isCover) ?? i.images.find((x) => x.status === "APPROVED"))?.src ?? (i.photos[0] ? photoUrls[i.photos[0]] ?? null : null);

  return (
    <>
      <PageHeader title="Catalogue" subtitle={`${items.length} ${items.length === 1 ? "item" : "items"} on your shelves.`}
        actions={<Button variant="primary" onClick={() => open(null)}><Plus size={18} strokeWidth={1.5} aria-hidden />Add item</Button>} />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-52 flex-1 md:max-w-xs">
          <span className="sr-only">Search by name or serial</span>
          <Search size={16} strokeWidth={1.5} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or serial"
            className="min-h-11 w-full rounded-control border border-line-strong bg-sunken pl-9 pr-3 text-sm text-ink placeholder:text-ink-3 hover:border-ink-3 focus-visible:border-iris" />
        </label>
        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-1.5">
          <Chip active={cat === null} onClick={() => setCat(null)}>All</Chip>
          {CATEGORIES.map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(cat === c ? null : c)}>{CATEGORY_LABEL[c]}</Chip>)}
        </div>
        <div role="group" aria-label="View" className="ml-auto flex rounded-control border border-line-strong bg-surface p-0.5">
          {([["grid", LayoutGrid, "Grid view"], ["table", Table2, "Table view"]] as const).map(([v, Icon, label]) => (
            <button key={v} type="button" aria-label={label} aria-pressed={view === v} onClick={() => chooseView(v)}
              className={cn("flex size-11 items-center justify-center rounded-[8px] transition-colors", view === v ? "bg-elevated text-ink" : "text-ink-2 hover:text-ink")}>
              <Icon size={18} strokeWidth={1.5} aria-hidden />
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState icon={<PackageOpen size={32} strokeWidth={1.5} />} title="No items yet" body="Add your first item to start taking bookings." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Search size={32} strokeWidth={1.5} />} title="Nothing matches" body="Try a different search or category." action={<Button onClick={() => { setQ(""); setCat(null); }}>Clear filters</Button>} />
      ) : view === "grid" ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((i) => (
            <li key={i.id} className="relative">
              <GearCard id={i.id} name={i.name} category={CATEGORY_LABEL[i.category as keyof typeof CATEGORY_LABEL] ?? i.category} dayRatePaise={i.dayRatePaise}
                depositPaise={deposit(i)} status={i.status} tint={TINT[i.category]} imageUrl={thumb(i)} onClick={() => open(i.id)} />
              <button type="button" aria-label={`QR label for ${i.name}`} onClick={() => setQrItem(i)}
                className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-control bg-canvas/80 text-ink-2 backdrop-blur hover:text-ink">
                <QrCode size={18} strokeWidth={1.5} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <DataTable rows={filtered} onRowClick={(r) => open(r.id)} columns={[
          { key: "name", header: "Item", render: (r) => <span><span className="block font-medium">{r.name}</span><span className="block font-mono text-xs text-ink-2">{r.serial}</span></span> },
          { key: "cat", header: "Category", render: (r) => CATEGORY_LABEL[r.category as keyof typeof CATEGORY_LABEL] ?? r.category },
          { key: "rate", header: "Day rate", align: "right", render: (r) => formatInr(r.dayRatePaise) },
          { key: "dep", header: "Deposit", align: "right", render: (r) => formatInr(deposit(r)) },
          { key: "val", header: "Value", align: "right", render: (r) => formatInr(r.valuePaise) },
          { key: "st", header: "Status", render: (r) => <StatusPill status={r.status} /> },
          { key: "qr", header: "Label", align: "right", render: (r) => (
            <button type="button" aria-label={`QR label for ${r.name}`} onClick={(e) => { e.stopPropagation(); setQrItem(r); }}
              className="inline-flex size-11 items-center justify-center rounded-control text-ink-2 hover:bg-elevated hover:text-ink"><QrCode size={18} strokeWidth={1.5} aria-hidden /></button>) },
        ]} />
      )}

      <ItemDrawer key={drawer.session} open={drawer.open} onOpenChange={(o) => setDrawer((d) => ({ ...d, open: o }))}
        item={editing} photoUrls={photoUrls} onCreated={(id) => setDrawer((d) => ({ ...d, itemId: id }))} onOpenQr={(i) => setQrItem(i)} canCheckLicence={canCheckLicence} />
      <QrLabelModal item={qrItem} onClose={() => setQrItem(null)} />
    </>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cn("min-h-11 min-w-11 rounded-chip border px-3 text-sm transition-colors", active ? "border-iris bg-iris-soft text-ink" : "border-line-strong text-ink-2 hover:text-ink")}>
      {children}
    </button>
  );
}
