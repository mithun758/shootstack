import { Skeleton } from "@/components/ui/data";

/**
 * What a route shows while its data is on the way: the real heading, so the first paint is the page's own
 * title and not a blank, and quiet placeholders shaped like what is coming.
 */
export function PageLoading({ title, subtitle, rows = 3, cols = 1 }: { title: string; subtitle?: string; rows?: number; cols?: 1 | 2 | 3 }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-ink-2">{subtitle}</p> : <Skeleton className="mt-2 h-5 w-64" />}
      </div>
      <div className={cols === 1 ? "space-y-3" : cols === 2 ? "grid gap-3 md:grid-cols-2" : "grid gap-3 md:grid-cols-2 xl:grid-cols-3"} aria-hidden>
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
