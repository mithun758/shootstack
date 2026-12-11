"use client";
import * as React from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/data";
import { Drawer } from "@/components/ui/overlays";
import { relativeWithClock } from "@/lib/domain/time";
import { cn } from "@/lib/utils";
import { loadNotificationsAction, markReadAction, setWhatsAppAction, unreadCountAction } from "@/lib/actions/notifications";
import type { NotificationDTO } from "@/lib/db/notifications";

const TONE: Record<NotificationDTO["tone"], string> = { info: "var(--sky)", success: "var(--mint)", warning: "var(--amber)", alert: "var(--coral)" };

/** Unread count in the corner, the list in a drawer, and the one control for WhatsApp consent. */
export function NotificationBell({ className }: { className?: string }) {
  const [count, setCount] = React.useState(0);
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<NotificationDTO[] | null>(null);
  const [whatsapp, setWhatsapp] = React.useState(false);

  // The count is fetched after the page is on screen, so the bell never holds up the page itself.
  React.useEffect(() => {
    let live = true;
    const tick = () => { if (document.visibilityState === "visible") unreadCountAction().then((n) => live && setCount(n)).catch(() => {}); };
    tick();
    const t = setInterval(tick, 45_000);
    window.addEventListener("ss:live", tick); // the live check found something changed: look at the count now
    return () => { live = false; clearInterval(t); window.removeEventListener("ss:live", tick); };
  }, []);

  const load = React.useCallback(async () => {
    const r = await loadNotificationsAction().catch(() => null);
    if (r) { setItems(r.items); setCount(r.unread); setWhatsapp(r.whatsapp); }
  }, []);
  React.useEffect(() => { if (open) void load(); else setItems(null); }, [open, load]);

  async function readAll() { await markReadAction(); await load(); }
  async function readOne(id: string) { setItems((xs) => xs?.map((x) => (x.id === id ? { ...x, read: true } : x)) ?? null); setCount((c) => Math.max(0, c - 1)); void markReadAction([id]); setOpen(false); }
  async function toggle() { const next = !whatsapp; setWhatsapp(next); setWhatsapp(await setWhatsAppAction(next).catch(() => !next)); }

  const Icon = count > 0 ? BellRing : Bell;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={count > 0 ? `Alerts ${count > 9 ? "9+" : count}` : "Alerts"}
        className={cn("mono flex min-h-11 min-w-11 items-center justify-center gap-1.5 border-b border-transparent text-ink-2 transition-colors duration-[var(--t-fast)] hover:border-accent hover:text-accent", className)}>
        <Icon size={16} strokeWidth={1.5} aria-hidden className="sm:hidden" />
        <span><span className="hidden sm:inline">Alerts </span>{count > 0 && <span className="tnum text-accent">{count > 9 ? "9+" : count}</span>}</span>
      </button>
      <Drawer open={open} onOpenChange={setOpen} title="Notifications" description={count > 0 ? `${count} unread` : "You are all caught up."}>
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 border-y border-line py-3">
            <div className="min-w-0"><p id="wa-label" className="text-sm font-medium">WhatsApp updates</p><p id="wa-hint" className="text-xs text-ink-2">We message the number on your account. Turn this off any time.</p></div>
            <button type="button" role="switch" aria-checked={whatsapp} aria-labelledby="wa-label" aria-describedby="wa-hint" onClick={toggle} className="flex min-h-11 shrink-0 items-center gap-3">
              <span className="mono w-7 text-right">{whatsapp ? "On" : "Off"}</span>
              <span className={cn("flex h-6 w-11 items-center rounded-pill border border-ink px-0.5 transition-colors duration-[var(--t-base)]", whatsapp ? "justify-end" : "justify-start")}>
                <span className="size-4 rounded-pill bg-ink" /></span>
            </button>
          </div>
          {count > 0 && <div className="flex justify-end"><Button variant="ghost" onClick={readAll}>Mark all as read</Button></div>}
          {items === null ? <div className="space-y-2" aria-hidden><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
            : items.length === 0 ? <p className="border-y border-line py-8 text-ink-2">Nothing yet. Updates about your bookings will show up here.</p>
            : (
              <ul className="border-t border-line">
                {items.map((n) => (
                  <li key={n.id}>
                    <Link href={n.href} onClick={() => readOne(n.id)} className={cn("flex min-h-[64px] gap-3 border-b border-line py-3 transition-colors duration-[var(--t-fast)] hover:bg-sunken", !n.read && "border-l-2 border-l-[var(--fg-accent)] pl-3")}>
                      <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: n.read ? "transparent" : TONE[n.tone], border: n.read ? "1px solid var(--border-strong)" : "none" }} />
                      <span className="min-w-0">
                        <span className={cn("block text-sm", n.read ? "text-ink-2" : "font-medium text-ink")}>{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</span>
                        <span className="block text-sm text-ink-2">{n.body}</span>
                        <span className="mt-1 block text-xs text-ink-2">{relativeWithClock(new Date(n.at))}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </Drawer>
    </>
  );
}
