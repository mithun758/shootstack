import { Skeleton } from "@/components/ui/data";

export default function Loading() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col px-4 pb-6 pt-4" aria-busy="true" aria-live="polite">
      <header className="mb-6"><Skeleton className="h-5 w-40" /><h1 className="font-heading text-3xl font-semibold">Scan mode</h1></header>
      <div className="space-y-2" aria-hidden><Skeleton className="h-[72px]" /><Skeleton className="h-[72px]" /><Skeleton className="h-[72px]" /></div>
      <span className="sr-only">Loading</span>
    </main>
  );
}
