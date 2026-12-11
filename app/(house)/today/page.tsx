import { requireRole } from "@/lib/auth/guards";
import { AppShell, EmptyHome } from "@/components/shell/app-shell";

export default async function Page() {
  const user = await requireRole("HOUSE_ADMIN");
  return (
    <AppShell role={user.role} title="Today" subtitle="Pickups, returns and anything overdue.">
      <EmptyHome heading="Nothing moving today" body="New requests will appear in your inbox." />
    </AppShell>
  );
}
