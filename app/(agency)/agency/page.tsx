import { requireRole } from "@/lib/auth/guards";
import { AppShell, EmptyHome } from "@/components/shell/app-shell";

export default async function Page() {
  const user = await requireRole("AGENCY");
  return (
    <AppShell role={user.role} title="Agency" subtitle="Payment links sent to you open on their own page.">
      <EmptyHome heading="No payment links yet" body="When a creator sends you a link, you can fund it without signing in." />
    </AppShell>
  );
}
