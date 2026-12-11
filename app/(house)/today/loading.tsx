import { Skeleton } from "@/components/ui/data";

/** The real heading first, then placeholders in the shape of the board, so nothing jumps when the data arrives. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="mb-6"><h1 className="text-2xl md:text-3xl">Today</h1><Skeleton className="mt-2 h-5 w-48" /></div>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-hidden>{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
      <div className="grid gap-6 xl:grid-cols-3" aria-hidden>{Array.from({ length: 3 }, (_, i) => <div key={i} className="space-y-3"><Skeleton className="h-6 w-32" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>)}</div>
      <span className="sr-only">Loading</span>
    </div>
  );
}
