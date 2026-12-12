import { Suspense } from "react";
import { getSession } from "@/lib/auth/session";
import { Nav } from "@/components/shell/nav";
import { PillLink } from "@/components/ui/button";
import { TrayProvider, KitTray } from "@/components/gear/tray";
import { ROLE_HOME } from "@/lib/auth/roles";

/** The rack is public. Signed in or not, anyone can look and build a kit. */
export default async function GearLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession().catch(() => null);
  const viewer = !user ? null : user.role === "CREATOR" ? "CREATOR" : "OTHER";
  return (
    <TrayProvider>
      <Nav home="/" links={[{ href: "/gear", label: "Gear" }]} cta={user ? <PillLink variant="secondary" href={ROLE_HOME[user.role]}>My home</PillLink> : <PillLink variant="secondary" href="/login">Sign in</PillLink>} />
      <main className="mx-auto min-h-dvh max-w-[1600px] px-5 pb-40 pt-24 md:px-8 lg:pr-[360px]">{children}</main>
      <footer className="mono border-t border-line px-5 py-6 text-fg-muted md:px-8 lg:pr-[360px]"><a href="/credits" className="link-draw inline-flex min-h-11 items-center">Picture credits</a></footer>
      <Suspense fallback={null}><KitTray viewer={viewer} /></Suspense>
    </TrayProvider>
  );
}
