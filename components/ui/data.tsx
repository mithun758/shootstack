"use client";
import * as React from "react";
import { cn } from "@/lib/utils";

/** A still bar in the stage colour. Nothing loops. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton", className)} />;
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 border-y border-line py-12">
      {icon && <div className="text-fg-muted" aria-hidden>{icon}</div>}
      <p className="display text-2xl">{title}</p>
      <p className="body-copy text-ink-2">{body}</p>
      {action}
    </div>
  );
}

export interface Column<T> { key: string; header: string; align?: "left" | "right"; render: (row: T) => React.ReactNode; mono?: boolean }

/** A hairline-ruled table. Rows arrive 40 ms apart (max 8). Loading and empty are first-class states. */
export function DataTable<T extends { id: string }>({ columns, rows, loading, empty, onRowClick }: {
  columns: Column<T>[]; rows: T[]; loading?: boolean; empty?: React.ReactNode; onRowClick?: (row: T) => void;
}) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table, scrolls sideways on small screens">
      <table className="w-full min-w-[560px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-y border-line">
            {columns.map((c) => <th key={c.key} scope="col" className={cn("mono py-3 pr-4 font-normal text-fg-muted", c.align === "right" && "text-right")}>{c.header}</th>)}
          </tr>
        </thead>
        <tbody>
          {loading && Array.from({ length: 4 }, (_, i) => (
            <tr key={i} className="border-b border-line">
              {columns.map((c) => <td key={c.key} className="py-3 pr-4"><Skeleton className="h-4 w-3/4" /></td>)}
            </tr>
          ))}
          {!loading && rows.map((row, i) => (
            <tr key={row.id} data-reveal="up" style={{ ["--d" as string]: `${Math.min(i, 7) * 0.04}s` }}
              tabIndex={onRowClick ? 0 : undefined} onClick={() => onRowClick?.(row)}
              onKeyDown={(e) => { if (onRowClick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onRowClick(row); } }}
              className={cn("border-b border-line transition-colors duration-[var(--t-fast)]", onRowClick && "cursor-pointer hover:bg-sunken")}>
              {columns.map((c) => <td key={c.key} className={cn("py-3 pr-4 align-middle", c.align === "right" && "text-right tnum", c.mono && "mono")}>{c.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!loading && rows.length === 0 && <div className="py-6">{empty}</div>}
    </div>
  );
}
