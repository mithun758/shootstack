import { signOut } from "@/lib/actions/auth";
import { ROLE_LABEL } from "@/lib/auth/roles";
import type { Role } from "@prisma/client";

export function AppShell({ role, title, subtitle, children }: { role: Role; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 md:px-6">
          <span className="font-heading text-base font-semibold">ShootStack <span className="ml-2 text-xs font-normal text-ink-2">{ROLE_LABEL[role]}</span></span>
          <form action={signOut}>
            <button className="min-h-11 rounded-control px-3 text-sm text-ink-2 hover:text-ink">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-8 md:px-6">
        <h1 className="text-2xl md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-2">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}

export function EmptyHome({ heading, body }: { heading: string; body: string }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
      <p className="font-heading text-lg font-semibold">{heading}</p>
      <p className="mt-1 max-w-sm text-ink-2">{body}</p>
    </div>
  );
}
