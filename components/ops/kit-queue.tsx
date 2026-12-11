"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/data";
import { Drawer } from "@/components/ui/overlays";
import { Odometer } from "@/components/ui/odometer";
import { Select } from "@/components/ui/inputs";
import { SHOOT_TYPE_LABEL } from "@/lib/validation/creator";
import { CATEGORY_LABEL } from "@/lib/validation/item";
import { formatInr } from "@/lib/domain/money";
import { relativeWithClock } from "@/lib/domain/time";
import { sendKitAction } from "@/app/(ops)/actions";

interface HouseOpt { id: string; name: string; suggested: string[]; missing: { category: string; qty: number }[]; items: { id: string; name: string; category: string; dayRatePaise: number; depositPaise: number }[] }
export interface KitBrief { id: string; shootType: string; notes: string | null; createdAt: string; creatorName: string; handle: string; fileUrl: string | null; houses: HouseOpt[] }

const cat = (c: string) => CATEGORY_LABEL[c as keyof typeof CATEGORY_LABEL] ?? c;

export function KitQueue({ briefs }: { briefs: KitBrief[] }) {
  const [open, setOpen] = React.useState<KitBrief | null>(null);
  if (briefs.length === 0) return <EmptyState icon={<PackageCheck size={32} strokeWidth={1.5} />} title="No briefs waiting" body="New briefs from creators will appear here." />;
  return (
    <>
      <ul className="grid gap-3">
        {briefs.map((b) => (
          <li key={b.id}>
            <button type="button" onClick={() => setOpen(b)} className="flex w-full flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 text-left transition-colors hover:border-line-strong hover:bg-elevated">
              <span><span className="block font-heading text-base font-semibold">{SHOOT_TYPE_LABEL[b.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? b.shootType} shoot for {b.creatorName}</span>
                <span className="block text-xs text-ink-2">{b.handle} · sent {relativeWithClock(new Date(b.createdAt))}{b.fileUrl ? " · brief attached" : ""}</span></span>
              <span className="text-sm font-medium text-iris-text">Build kit</span>
            </button>
          </li>
        ))}
      </ul>
      {open && <KitBuilder key={open.id} brief={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function KitBuilder({ brief, onClose }: { brief: KitBrief; onClose: () => void }) {
  const router = useRouter();
  const [houseId, setHouseId] = React.useState(brief.houses[0]?.id ?? "");
  const house = brief.houses.find((h) => h.id === houseId);
  const [picked, setPicked] = React.useState<string[]>(brief.houses[0]?.suggested ?? []);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();

  const chosen = house?.items.filter((i) => picked.includes(i.id)) ?? [];
  const perDay = chosen.reduce((s, i) => s + i.dayRatePaise, 0);
  const deposit = chosen.reduce((s, i) => s + i.depositPaise, 0);
  const byCat = (house?.items ?? []).reduce<Record<string, HouseOpt["items"]>>((m, i) => ((m[i.category] ??= []).push(i), m), {});

  function changeHouse(id: string) { setHouseId(id); setPicked(brief.houses.find((h) => h.id === id)?.suggested ?? []); setError(undefined); }

  async function send() {
    setBusy(true); setError(undefined);
    const r = await sendKitAction({ briefId: brief.id, houseId, itemIds: picked }).catch(() => ({ ok: false as const, message: "We could not send the kit. Try again." }));
    setBusy(false);
    if (!r.ok) return setError(r.message);
    toast.success(`Kit sent to ${brief.creatorName}`);
    onClose(); router.refresh();
  }

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} title={`Kit for ${brief.creatorName}`} description={`${SHOOT_TYPE_LABEL[brief.shootType as keyof typeof SHOOT_TYPE_LABEL] ?? brief.shootType} shoot. Items come from one house.`}>
      <div className="space-y-5">
        {(brief.notes || brief.fileUrl) && (
          <div className="rounded-card border border-line bg-sunken p-3 text-sm">
            {brief.notes && <p><span className="text-xs text-ink-2">Their notes</span><br />{brief.notes}</p>}
            {brief.fileUrl && <a href={brief.fileUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 font-medium underline underline-offset-4"><ExternalLink size={14} strokeWidth={1.5} aria-hidden />Open brief<span className="sr-only"> in a new tab</span></a>}
          </div>
        )}
        {brief.houses.length === 0 ? <p className="text-ink-2">No houses have available items yet.</p> : (
          <>
            <Select label="Rental house" value={houseId} onChange={(e) => changeHouse(e.target.value)}>
              {brief.houses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </Select>
            {house && house.missing.length > 0 && <p role="status" className="rounded-control border border-amber px-3 py-2 text-sm text-amber">This house cannot cover: {house.missing.map((m) => `${m.qty} × ${cat(m.category).toLowerCase()}`).join(", ")}. Pick another house or add what you can.</p>}
            <div className="space-y-4">
              {Object.entries(byCat).map(([c, items]) => (
                <fieldset key={c}>
                  <legend className="mb-1.5 text-xs font-medium text-ink-2">{cat(c)}</legend>
                  <ul className="space-y-1.5">
                    {items.map((i) => (
                      <li key={i.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-line px-3 py-2 hover:bg-elevated has-[:checked]:border-iris has-[:checked]:bg-iris-soft">
                          <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={picked.includes(i.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, i.id] : p.filter((x) => x !== i.id)))} />
                          <span className="min-w-0 flex-1 truncate text-sm">{i.name}</span>
                          <span className="tnum text-xs text-ink-2">{formatInr(i.dayRatePaise)} / day</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              ))}
            </div>
            <dl className="space-y-2 rounded-card border border-line p-3 text-sm">
              <div className="flex justify-between"><dt className="text-ink-2">{chosen.length} {chosen.length === 1 ? "item" : "items"}, per day</dt><dd><Odometer paise={perDay} /></dd></div>
              <div className="flex justify-between"><dt className="text-ink-2">Deposit held</dt><dd><Odometer paise={deposit} /></dd></div>
            </dl>
          </>
        )}
        {error && <p role="alert" className="text-sm text-coral">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4"><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={picked.length === 0 || !house} onClick={send}>Send kit to creator</Button></div>
      </div>
    </Drawer>
  );
}
