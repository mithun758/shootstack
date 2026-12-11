import { requireRole } from "@/lib/auth/guards";
import { TopShell } from "@/components/shell/top-shell";

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  await requireRole("OPS");
  return <TopShell role="OPS" nav={[{ href: "/kyc-queue", label: "KYC queue" }, { href: "/kit-queue", label: "Kit queue" }]}>{children}</TopShell>;
}
