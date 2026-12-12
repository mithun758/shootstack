import { requireRole } from "@/lib/auth/guards";
import { TopShell } from "@/components/shell/top-shell";

/** Inventory staff and house admins share these screens; everyone else gets a plain 404. */
export default async function InventoryLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("INVENTORY", "HOUSE_ADMIN");
  return <TopShell role={user.role} nav={[{ href: "/inventory/images/review", label: "Review images" }, { href: "/inventory/catalogue", label: "Items" }, { href: "/gear", label: "The rack" }]}>{children}</TopShell>;
}
