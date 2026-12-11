import { requireRole } from "@/lib/auth/guards";
import { BriefForm } from "@/components/creator/brief-form";
import { Screen } from "@/components/shell/screen";
import { DEMO_BRIEFS } from "@/prisma/demo-world";

export const metadata = { title: "Start a shoot · ShootStack" };

export default async function BriefPage() {
  await requireRole("CREATOR"); // a renter still being verified can build a kit; placing the order waits for the check
  return (
    <Screen eyebrow="New shoot" step={1} total={7} code="BRIEF" title="Drop the brief." titleLines={["Drop the", "brief."]}
      lede="A PDF, a paragraph, or one of ours. We read it, pick the gear, and show you the kit.">
      <BriefForm demos={DEMO_BRIEFS.map(({ id, title, from }) => ({ id, title, from }))} />
    </Screen>
  );
}
