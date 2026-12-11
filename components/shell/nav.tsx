"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface NavLink { href: string; label: string }

/**
 * Fixed bar, 64 px, the page ground at 82% with a 14 px blur and a hairline below.
 * Left: SHOOTSTACK in display 800, then a period in the accent. Right: mono links, each with a 1px bottom border
 * that turns accent on hover, then one pill.
 */
export function Nav({ links, cta, home = "/", right, mobileLinks }: { links: NavLink[]; cta?: React.ReactNode; home?: string; right?: React.ReactNode; mobileLinks?: boolean }) {
  const path = usePathname();
  return (
    <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] backdrop-blur-[14px]">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-6 px-5 md:px-8">
        <Link href={home} aria-label="ShootStack, home" className="display flex min-h-11 items-center text-[16px] font-extrabold tracking-[-0.035em]">
          SHOOTSTACK<span className="text-accent">.</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-3 sm:gap-5 md:gap-7">
          {links.map((l) => {
            const on = path === l.href || path.startsWith(`${l.href}/`);
            return (
              <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
                className={cn("mono min-h-11 min-w-11 items-center whitespace-nowrap justify-center border-b border-transparent transition-colors duration-[var(--t-fast)] hover:border-accent hover:text-accent", mobileLinks ? "flex" : "hidden md:flex", on ? "border-ink" : "text-ink-2")}>
                {l.label}
              </Link>
            );
          })}
          {right}
          {cta}
        </nav>
      </div>
    </header>
  );
}
