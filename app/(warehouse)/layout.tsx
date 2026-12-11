import { requireRole } from "@/lib/auth/guards";

// The guard sits above the page's loading screen, so the wrong role gets a real 404 and not a streamed 200.
export default async function WarehouseLayout({ children }: { children: React.ReactNode }) {
  await requireRole("WAREHOUSE");
  return <div data-theme="light" className="min-h-dvh bg-canvas text-ink">{children}</div>;
}
