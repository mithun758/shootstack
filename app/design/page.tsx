import { notFound } from "next/navigation";
import { Gallery } from "./gallery";
import { Screen } from "@/components/shell/screen";
import { Nav } from "@/components/shell/nav";
import { PillLink } from "@/components/ui/button";

export const metadata = { title: "Design system · ShootStack" };

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <>
      <Nav links={[{ href: "/design", label: "System" }, { href: "/design/legacy", label: "Legacy" }]} cta={<PillLink variant="primary" href="/">Landing</PillLink>} />
      <main className="mx-auto max-w-[1600px] px-5 pb-32 pt-28 md:px-8">
        <Screen eyebrow="DESIGN SYSTEM · STAGE 01" step={1} total={5} code="TOKENS" title="Components in every state" titleLines={["Components", "in every state."]}
          lede="Two colours and one accent. Hairlines, not cards. Mono labels, display figures, one curve.">
          <Gallery />
        </Screen>
      </main>
    </>
  );
}
