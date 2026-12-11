import { Skeleton } from "@/components/ui/data";

/**
 * What a route shows while its data is on the way: its real title, in display type, and quiet bars in the shape of
 * what is coming. Nothing loops.
 */
export function PageLoading({ title, subtitle, rows = 3, cols = 1 }: { title: string; subtitle?: string; rows?: number; cols?: 1 | 2 | 3 }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="mono mb-6 border-b border-line pb-3 text-fg-muted">Loading</div>
      <div className="mb-10">
        <h1 className="display-xl">{title}</h1>
        {subtitle ? <p className="body-copy mt-4 text-ink-2">{subtitle}</p> : <Skeleton className="mt-4 h-5 w-64" />}
      </div>
      <div className={cols === 1 ? "space-y-3" : cols === 2 ? "grid gap-3 md:grid-cols-2" : "grid gap-3 md:grid-cols-2 xl:grid-cols-3"} aria-hidden>
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-20" />)}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
