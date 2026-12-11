import { requireRole } from "@/lib/auth/guards";
import { AppShell, EmptyHome } from "@/components/shell/app-shell";

export default async function Page() {
  const user = await requireRole("CREATOR");
  return (
    <AppShell role={user.role} title="Your shoots" subtitle="Gear for your next shoot, funded through your brand deal.">
      <EmptyHome heading="No shoots yet" body="Start a shoot to build a kit and pick your dates." />
    </AppShell>
  );
}
