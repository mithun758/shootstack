"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RACK_CATEGORIES, rangeLabel } from "@/lib/gear-rack";
import { cn } from "@/lib/utils";

const pill = "mono inline-flex min-h-11 items-center rounded-pill border px-4 transition-colors duration-[var(--t-fast)]";
const on = "border-ink bg-ink text-[var(--bg)]", off = "border-line-strong text-ink hover:border-ink";

/** Sticky mono pills: category, "Available for…", brand, day rate, in stock now, and a search. All of it lives in the address, so a filtered rack can be shared. */
export function FilterBar({ brands, category }: { brands: string[]; category: string | null }) {
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  const [dates, setDates] = React.useState(false);
  const [q, setQ] = React.useState(sp.get("q") ?? "");
  const params = (patch: Record<string, string | null>) => { const n = new URLSearchParams(sp.toString()); for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); } n.delete("review"); return n.toString(); };
  const go = (patch: Record<string, string | null>) => router.replace(`${path}${params(patch) ? `?${params(patch)}` : ""}`, { scroll: false });
  const keep = sp.toString() ? `?${(() => { const n = new URLSearchParams(sp.toString()); n.delete("category"); return n.toString(); })()}` : "";
  const from = sp.get("from"), to = sp.get("to");
  React.useEffect(() => { const t = setTimeout(() => { if ((sp.get("q") ?? "") !== q) go({ q: q.trim() || null }); }, 350); return () => clearTimeout(t); });

  return (
    <div className="sticky top-16 z-20 -mx-5 border-b border-line bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] px-5 py-3 backdrop-blur-[10px] md:-mx-8 md:px-8" data-filter-bar>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/gear${keep}`} className={cn(pill, !category ? on : off)} aria-current={!category ? "page" : undefined}>ALL</Link>
        {RACK_CATEGORIES.map((c) => <Link key={c.slug} href={`/gear/${c.slug}${keep}`} className={cn(pill, category === c.slug ? on : off)} aria-current={category === c.slug ? "page" : undefined}>{c.label.toUpperCase()}</Link>)}
        <span aria-hidden className="mx-1 hidden h-5 w-px bg-line md:block" />
        <button type="button" aria-expanded={dates} onClick={() => setDates((d) => !d)} className={cn(pill, from && to ? on : off)}>{from && to ? `FREE ${rangeLabel(from, to)}` : "AVAILABLE FOR…"}</button>
        <label className={cn(pill, sp.get("brand") ? on : off, "relative gap-2")}>
          <span className="sr-only">Brand</span>
          <select value={sp.get("brand") ?? ""} onChange={(e) => go({ brand: e.target.value || null })} className="mono cursor-pointer appearance-none bg-transparent pr-1 uppercase outline-none">
            <option value="">BRAND</option>{brands.map((b) => <option key={b} value={b} className="text-ink">{b}</option>)}
          </select>
        </label>
        <label className={cn(pill, off, "gap-2")}>RATE ₹
          <input aria-label="Lowest day rate" inputMode="numeric" placeholder="MIN" defaultValue={sp.get("min") ?? ""} onBlur={(e) => go({ min: e.target.value.replace(/\D/g, "") || null })} className="mono w-14 bg-transparent outline-none placeholder:text-fg-muted" />–
          <input aria-label="Highest day rate" inputMode="numeric" placeholder="MAX" defaultValue={sp.get("max") ?? ""} onBlur={(e) => go({ max: e.target.value.replace(/\D/g, "") || null })} className="mono w-14 bg-transparent outline-none placeholder:text-fg-muted" />
        </label>
        <button type="button" aria-pressed={sp.get("stock") === "1"} onClick={() => go({ stock: sp.get("stock") === "1" ? null : "1" })} className={cn(pill, sp.get("stock") === "1" ? on : off)}>IN STOCK NOW</button>
        <label className="ml-auto flex min-h-11 min-w-[11rem] items-center gap-2 border-b border-line-strong focus-within:border-ink">
          <span className="sr-only">Search the rack</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="SEARCH" className="mono w-full bg-transparent outline-none placeholder:text-fg-muted" />
        </label>
      </div>
      {dates && (
        <form className="mt-3 flex flex-wrap items-end gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const a = String(f.get("from")), b = String(f.get("to")); if (a && b && b > a) { go({ from: a, to: b }); setDates(false); } }}>
          <label className="mono text-fg-muted">PICKUP<input type="date" name="from" defaultValue={from ?? ""} className="mt-1 block min-h-11 border-b border-line-strong bg-transparent text-ink outline-none" /></label>
          <label className="mono text-fg-muted">RETURN<input type="date" name="to" defaultValue={to ?? ""} className="mt-1 block min-h-11 border-b border-line-strong bg-transparent text-ink outline-none" /></label>
          <button type="submit" className={cn(pill, on)}>SHOW WHAT&rsquo;S FREE</button>
          {from && to && <button type="button" onClick={() => { go({ from: null, to: null }); setDates(false); }} className="link-draw mono text-fg-muted">CLEAR DATES</button>}
        </form>
      )}
    </div>
  );
}
