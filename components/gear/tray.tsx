"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GearImage } from "@/components/ui/gear-image";
import { createKitFromTrayAction } from "@/app/gear/actions";
import type { ResolvedImage } from "@/lib/gear-image";
import { formatInr } from "@/lib/domain/money";
import { cn } from "@/lib/utils";

export interface TrayItem { modelKey: string; name: string; category: string; ratePaise: number; depositPaise: number; qty: number; image: ResolvedImage | null }
interface Ctx { items: TrayItem[]; add: (i: Omit<TrayItem, "qty">) => void; remove: (modelKey: string) => void; clear: () => void; count: number; ready: boolean }
const TrayContext = React.createContext<Ctx | null>(null);
const KEY = "ss_tray_v1";
export const useTray = () => { const c = React.useContext(TrayContext); if (!c) throw new Error("useTray needs a TrayProvider"); return c; };

/** The kit-in-progress, kept in this browser so a visitor can build one before signing in. */
export function TrayProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<TrayItem[]>([]);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => { try { const raw = localStorage.getItem(KEY); if (raw) setItems(JSON.parse(raw)); } catch { /* an unreadable tray starts empty */ } setReady(true); }, []);
  React.useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* private mode */ } }, [items, ready]);
  const add = React.useCallback((i: Omit<TrayItem, "qty">) => setItems((cur) => cur.some((x) => x.modelKey === i.modelKey) ? cur.map((x) => x.modelKey === i.modelKey ? { ...x, qty: Math.min(10, x.qty + 1) } : x) : [...cur, { ...i, qty: 1 }]), []);
  const remove = React.useCallback((k: string) => setItems((cur) => cur.flatMap((x) => x.modelKey !== k ? [x] : x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : [])), []);
  const clear = React.useCallback(() => setItems([]), []);
  const value = React.useMemo(() => ({ items, add, remove, clear, ready, count: items.reduce((n, x) => n + x.qty, 0) }), [items, add, remove, clear, ready]);
  return <TrayContext.Provider value={value}>{children}</TrayContext.Provider>;
}

export function AddToKit({ item, className }: { item: Omit<TrayItem, "qty">; className?: string }) {
  const { add, items } = useTray();
  const have = items.find((x) => x.modelKey === item.modelKey)?.qty ?? 0;
  return <button type="button" data-add-to-kit={item.modelKey} onClick={() => add(item)} className={cn("link-draw mono text-ink", className)}>{have ? `+ ADD ANOTHER · ${have} IN KIT` : "+ ADD TO KIT"}</button>;
}

/**
 * The tray: a right rail on wide screens and a strip at the foot of narrow ones, with thumbnails, the count and the running
 * total. "Review kit" builds a draft order and opens the same kit screen the brief flow uses. Signed out, it sends the
 * visitor to sign in first; the tray is still here when they come back, and the kit is made then.
 */
export function KitTray({ viewer }: { viewer: "CREATOR" | "OTHER" | null }) {
  const { items, remove, clear, count, ready } = useTray();
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  const [busy, setBusy] = React.useState(false);
  const from = sp.get("from"), to = sp.get("to");
  const range = React.useMemo(() => (from && to ? { from, to } : null), [from, to]);
  const days = range ? Math.max(1, Math.round((Date.UTC(+to!.slice(0, 4), +to!.slice(5, 7) - 1, +to!.slice(8, 10)) - Date.UTC(+from!.slice(0, 4), +from!.slice(5, 7) - 1, +from!.slice(8, 10))) / 86_400_000)) : 1;
  const perDay = items.reduce((n, i) => n + i.ratePaise * i.qty, 0);
  const deposit = items.reduce((n, i) => n + i.depositPaise * i.qty, 0);
  const [open, setOpen] = React.useState(false);

  const review = React.useCallback(async () => {
    if (busy || items.length === 0) return;
    if (viewer === null) { router.push(`/login?next=${encodeURIComponent(`${path}?${new URLSearchParams({ ...(range ?? {}), review: "1" }).toString()}`)}`); return; }
    if (viewer === "OTHER") { toast.error("Kits are built from a renter account. Sign in as a renter to carry on."); return; }
    setBusy(true);
    const r = await createKitFromTrayAction(items.map((i) => ({ modelKey: i.modelKey, qty: i.qty })), range).catch(() => ({ ok: false as const, message: "We could not build your kit. Try again." }));
    if (!r.ok) { setBusy(false); return toast.error(r.message); }
    clear();
    router.push(`/shoots/${r.briefId}`);
  }, [busy, items, viewer, router, path, range, clear]);

  // Back from signing in with a kit waiting: build it now.
  const auto = React.useRef(false);
  React.useEffect(() => { if (ready && sp.get("review") === "1" && viewer === "CREATOR" && items.length && !auto.current) { auto.current = true; void review(); } }, [ready, sp, viewer, items.length, review]);

  if (!ready || count === 0) return null;
  const list = (
    <ul className="divide-y divide-line border-y border-line" aria-label="Kit so far">
      {items.map((i) => (
        <li key={i.modelKey} data-tray-item={i.modelKey} className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 py-2">
          <GearImage item={i} image={i.image} width={48} />
          <span className="min-w-0"><span className="block truncate text-[14px]">{i.name}</span><span className="mono text-fg-muted">{i.qty > 1 ? `${i.qty} × ` : ""}{formatInr(i.ratePaise)} / DAY</span></span>
          <button type="button" aria-label={`Remove ${i.name}`} onClick={() => remove(i.modelKey)} className="link-draw mono text-fg-muted">REMOVE</button>
        </li>
      ))}
    </ul>
  );
  const totals = (
    <p className="mono tnum" data-tray-total aria-live="polite">
      {count} {count === 1 ? "ITEM" : "ITEMS"} · {formatInr(perDay * days)} {range ? `FOR ${days} ${days === 1 ? "DAY" : "DAYS"}` : "PER DAY"} · DEPOSIT {formatInr(deposit)}
    </p>
  );
  return (
    <>
      <aside aria-label="Your kit" data-kit-tray className="fixed bottom-0 right-0 top-16 z-30 hidden w-[320px] flex-col overflow-y-auto border-l border-line bg-canvas p-5 lg:flex">
        <p className="mono mb-3 text-accent">YOUR KIT</p>
        {list}
        <div className="mt-4">{totals}</div>
        <div className="mt-5 flex flex-col gap-3">
          <Button variant="primary" size="lg" loading={busy} onClick={review}>Review kit</Button>
          <button type="button" onClick={review} className="link-draw mono self-start text-ink">ADD DETAILS</button>
        </div>
      </aside>
      <aside aria-label="Your kit" data-kit-tray-mobile className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas lg:hidden">
        {open && <div className="max-h-[50vh] overflow-y-auto px-4 pt-3">{list}</div>}
        <div className="flex items-center gap-3 px-4 py-3">
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <span className="flex shrink-0 -space-x-2">{items.slice(0, 3).map((i) => <span key={i.modelKey} className="border border-canvas"><GearImage item={i} image={i.image} width={40} /></span>)}</span>
            <span className="min-w-0">{totals}</span>
          </button>
          <Button variant="primary" loading={busy} onClick={review}>Review kit</Button>
        </div>
      </aside>
    </>
  );
}
