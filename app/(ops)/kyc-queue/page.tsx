import { requireRole } from "@/lib/auth/guards";
import { AppShell, EmptyHome } from "@/components/shell/app-shell";

export default async function Page() {
  const user = await requireRole("OPS");
  return (
    <AppShell role={user.role} title="KYC queue" subtitle="Creators waiting to be activated.">
      <EmptyHome heading="All caught up" body="New sign-ups will appear here." />
    </AppShell>
  );
}
