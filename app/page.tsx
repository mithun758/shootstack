import type { Metadata } from "next";
import { Nav } from "@/components/shell/nav";
import { PillLink } from "@/components/ui/button";
import { Hero } from "@/components/landing/hero";
import { CameraSubject } from "@/components/landing/subject";
import { Proof } from "@/components/landing/proof";
import { How } from "@/components/landing/how";
import { Passport } from "@/components/landing/passport";
import { Kits, type KitView } from "@/components/landing/kits";
import { Specs } from "@/components/landing/specs";
import { Close } from "@/components/landing/close";
import { DEMO_KITS, figures, kitTotals } from "@/prisma/demo-world";

export const metadata: Metadata = {
  title: "ShootStack · Your brief in. A shoot-ready kit out.",
  description: "Drop the brief a brand sent you. We build the kit and hold the deposit until the gear is checked back in. Gear for paid shoots in Bengaluru.",
};

// Everything on this page is computed from the build and the seeded demo world, so it can be made once and served as a file.
export const dynamic = "force-static";

const GROUNDS: Record<string, Pick<KitView, "ground" | "ink">> = {
  product: { ground: "stage", ink: "ink" },
  interview: { ground: "ink", ink: "ground" },
  "travel vlog": { ground: "accent-deep", ink: "ground" },
  food: { ground: "ground", ink: "ink" },
};

export default function Landing() {
  const fig = figures();
  const kits: KitView[] = Object.keys(DEMO_KITS).map((id) => {
    const t = kitTotals(id);
    return { id, label: t.label, items: t.items, count: t.count, dayRatePaise: t.dayRatePaise, depositPaise: t.depositPaise, ...GROUNDS[id] };
  });
  return (
    <>
      <Nav home="/" links={[{ href: "/gear", label: "Gear" }, { href: "#how", label: "How it works" }, { href: "#passport", label: "Passport" }, { href: "#kits", label: "Kits" }, { href: "#specs", label: "Specs" }]}
        cta={<PillLink variant="primary" href="/brief">Start a shoot</PillLink>} />
      <main>
        <Hero subject={<CameraSubject />} specs={[
          { label: "Items listed", value: String(fig.itemsListed) },
          { label: "Median deposit release", value: `${fig.medianReleaseMinutes} min` },
          { label: "Rental houses live", value: String(fig.housesLive) },
        ]} />
        <Proof />
        <How />
        <Passport />
        <Kits kits={kits} />
        <Specs />
        <Close />
      </main>
    </>
  );
}
