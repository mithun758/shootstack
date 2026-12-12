"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { NotificationBell } from "./notification-bell";
import { LiveRefresh } from "./live-refresh";
import { CommandPalette, type CommandItem } from "@/components/ui/command-palette";
import { searchHouseAction } from "@/app/(house)/today/actions";
import { signOut as signOutAction } from "@/lib/actions/auth";
import { CalendarDays, Inbox, LayoutDashboard, Package, PackageCheck, ScrollText, Search, Wallet, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/today", label: "Today", icon: LayoutDashboard },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/catalogue", label: "Catalogue", icon: Package },
  { href: "/concerns", label: "Returns", icon: PackageCheck },
  { href: "/warehouse-desk", label: "Warehouse", icon: Package },
  { href: "/passports", label: "Passports", icon: ScrollText },
  { href: "/deposits", label: "Deposits", icon: Wallet },
];

export function HouseShell({ live, houseName, signOut, children }: { live?: React.ReactNode; houseName: React.ReactNode; signOut: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [palette, setPalette] = React.useState(false);
  const go = React.useCallback((href: string) => () => router.push(href), [router]);
  const commands: CommandItem[] = React.useMemo(() => [
    ...NAV.map((n) => ({ id: `nav-${n.href}`, label: n.label, group: "Go to", onSelect: go(n.href) })),
    { id: "act-add", label: "Add an item to the catalogue", group: "Actions", onSelect: go("/catalogue?add=1") },
    { id: "act-signout", label: "Sign out", group: "Actions", onSelect: () => { void signOutAction(); } },
  ], [go]);
  const search = React.useCallback(async (q: string): Promise<CommandItem[]> => {
    const r = await searchHouseAction(q);
    return [
      ...r.bookings.map((b) => ({ id: `bk-${b.id}`, label: `${b.code} · ${b.renter}`, hint: "Booking", onSelect: go(`/today?peek=${b.id}`) })),
      ...r.items.map((i) => ({ id: `it-${i.id}`, label: `${i.name} · ${i.serial}`, hint: "Passport", onSelect: go(`/passports/${i.id}`) })),
    ];
  }, [go]);
  return (
    <div className="min-h-dvh bg-canvas text-ink md:grid md:grid-cols-[232px_1fr]">
      {live ?? <LiveRefresh />}
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:h-dvh md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-4 py-3 md:block md:px-5 md:py-5">
          <div>
            <p className="font-heading text-base font-semibold">ShootStack</p>
            <p className="max-w-[200px] truncate text-xs text-ink-2">{houseName}</p>
          </div>
          <div className="flex items-center gap-1 md:absolute md:right-3 md:top-4"><NotificationBell /><div className="md:hidden">{signOut}</div></div>
        </div>
        <div className="hidden px-3 pb-3 md:block">
          <button type="button" onClick={() => setPalette(true)} className="flex min-h-11 w-full items-center gap-3 rounded-control border border-line-strong bg-sunken px-3 text-sm text-ink-2 transition-colors hover:text-ink">
            <Search size={16} strokeWidth={1.5} aria-hidden /><span className="flex-1 text-left">Search</span><kbd className="font-mono text-xs">⌘K</kbd>
          </button>
        </div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:px-3 md:pb-0">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = path === href || path.startsWith(`${href}/`);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={cn("flex min-h-11 items-center gap-3 whitespace-nowrap rounded-control px-3 text-sm font-medium transition-colors",
                  active ? "bg-iris-soft text-ink" : "text-ink-2 hover:bg-elevated hover:text-ink")}>
                <Icon size={20} strokeWidth={1.5} aria-hidden className={active ? "text-iris-text" : undefined} />{label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden px-3 pb-4 md:absolute md:bottom-0 md:block md:w-full">{signOut}</div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-8 md:py-8">{children}</main>
      <CommandPalette items={commands} search={search} open={palette} onOpenChange={setPalette} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-2">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}
