import { requireRole } from "@/lib/auth/guards";
import { signOut } from "@/lib/actions/auth";

export default async function Scan() {
  await requireRole("WAREHOUSE");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-4 py-6">
      <div>
        <h1 className="text-2xl">Scan mode</h1>
        <p className="mt-1 text-ink-2">Scan an item to start a pickup or a return.</p>
        <div className="mt-8 rounded-card border border-dashed border-line-strong bg-surface px-6 py-16 text-center text-ink-2">No jobs queued</div>
      </div>
      <form action={signOut}><button className="min-h-14 w-full rounded-control border border-line-strong text-base font-medium">Sign out</button></form>
    </main>
  );
}
