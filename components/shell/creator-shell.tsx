import { Nav } from "./nav";
import { NotificationBell } from "./notification-bell";
import { PillLink } from "@/components/ui/button";
import { signOut } from "@/lib/actions/auth";
import { LiveBaseline } from "./live-baseline";

/** The renter's frame: the fixed nav, the page, and whatever stays pinned to the foot of the screen. */
export function CreatorShell({ banner, footer, children }: { banner?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <LiveBaseline />
      <Nav home="/shoots" mobileLinks links={[{ href: "/shoots", label: "Shoots" }, { href: "/gear", label: "Gear" }, { href: "/wallet", label: "Deposits" }]}
        cta={<PillLink variant="primary" href="/brief" className="hidden sm:inline-flex">Start a shoot</PillLink>}
        right={<><NotificationBell /><form action={signOut}><button className="link-draw mono min-h-11 whitespace-nowrap px-1 text-ink-2">Sign out</button></form></>} />
      <div className="pt-16">
        {banner}
        <main className="mx-auto w-full max-w-[1600px] px-5 pb-32 pt-8 md:px-8 md:pt-10">{children}</main>
      </div>
      {footer && <div className="sticky bottom-0 z-30">{footer}</div>}
    </div>
  );
}
