"use client";
import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease, stagger } from "@/components/motion/presets";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("shimmer rounded-control bg-elevated", className)} />;
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      {icon && <div className="text-ink-2" aria-hidden>{icon}</div>}
      <p className="font-heading text-lg font-semibold">{title}</p>
      <p className="max-w-sm text-ink-2">{body}</p>
      {action}
    </div>
  );
}

export interface Column<T> { key: string; header: string; align?: "left" | "right"; render: (row: T) => React.ReactNode; mono?: boolean }

/** Rows enter 30 ms apart (max 8). Loading and empty are first-class states. */
export function DataTable<T extends { id: string }>({ columns, rows, loading, empty, onRowClick }: {
  columns: Column<T>[]; rows: T[]; loading?: boolean; empty?: React.ReactNode; onRowClick?: (row: T) => void;
}) {
  const calm = useReducedMotion();
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface" tabIndex={0} role="region" aria-label="Table, scrolls sideways on small screens">
      <table className="w-full min-w-[560px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-ink-2">
            {columns.map((c) => <th key={c.key} scope="col" className={cn("px-4 py-3 font-medium", c.align === "right" && "text-right")}>{c.header}</th>)}
          </tr>
        </thead>
        <tbody>
          {loading && Array.from({ length: 4 }, (_, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {columns.map((c) => <td key={c.key} className="px-4 py-3"><Skeleton className="h-4 w-3/4" /></td>)}
            </tr>
          ))}
          {!loading && rows.map((row, i) => (
            <motion.tr key={row.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: calm ? duration.reduced : duration.base, ease: ease.standard, delay: calm ? 0 : stagger.list(i) }}
              tabIndex={onRowClick ? 0 : undefined} onClick={() => onRowClick?.(row)}
              onKeyDown={(e) => { if (onRowClick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onRowClick(row); } }}
              className={cn("border-b border-line last:border-0", onRowClick && "cursor-pointer hover:bg-elevated")}>
              {columns.map((c) => <td key={c.key} className={cn("px-4 py-3 align-middle", c.align === "right" && "text-right tnum", c.mono && "font-mono text-xs")}>{c.render(row)}</td>)}
            </motion.tr>
          ))}
        </tbody>
      </table>
      {!loading && rows.length === 0 && <div className="p-6">{empty}</div>}
    </div>
  );
}
