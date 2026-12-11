import Link from "next/link";
import { NotificationBell } from "./notification-bell";
import { signOut } from "@/lib/actions/auth";
import { ROLE_LABEL } from "@/lib/auth/roles";
import type { Role } from "@prisma/client";

/** Top bar for creator and ops screens. Houses use the sidebar shell; warehouse is full screen. */
export function TopShell({ role, nav, banner, footer, children }: { role: Role; nav: { href: string; label: string }[]; banner?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/80 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-4 px-4 md:h-14 md:flex-nowrap md:px-6">
          <span className="flex min-h-14 flex-1 items-center font-heading text-base font-semibold md:flex-none">ShootStack<span className="ml-2 text-xs font-normal text-ink-2">{ROLE_LABEL[role]}</span></span>
          <nav aria-label="Main" className="order-last flex w-full gap-1 overflow-x-auto pb-2 md:order-none md:w-auto md:flex-1 md:pb-0">
            {nav.map((n) => <Link key={n.href} href={n.href} className="flex min-h-11 items-center rounded-control px-3 text-sm font-medium text-ink-2 hover:bg-elevated hover:text-ink">{n.label}</Link>)}
          </nav>
          <NotificationBell />
          <form action={signOut}><button className="min-h-11 rounded-control px-3 text-sm text-ink-2 hover:text-ink">Sign out</button></form>
        </div>
      </header>
      {banner}
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 md:px-6 md:py-8">{children}</main>
      {footer && <div className="sticky bottom-0 z-30 px-3 pb-3 pt-2">{footer}</div>}
    </div>
  );
}
