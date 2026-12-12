"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [{ href: "/w", label: "Tasks" }, { href: "/w/scan", label: "Scan" }, { href: "/w/me", label: "Me" }];

export function WarehouseTabs() {
  const path = usePathname();
  const on = (h: string) => (h === "/w" ? path === "/w" || path.startsWith("/w/jobs") : path.startsWith(h));
  return (
    <nav aria-label="Warehouse" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas">
      <ul className="mx-auto flex max-w-[520px]">
        {TABS.map((t) => (
          <li key={t.href} className="flex-1"><Link href={t.href} aria-current={on(t.href) ? "page" : undefined} className={cn("mono flex min-h-14 items-center justify-center border-t-2 transition-colors duration-[var(--t-fast)]", on(t.href) ? "border-accent text-ink" : "border-transparent text-fg-muted")}>{t.label.toUpperCase()}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
