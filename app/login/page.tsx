import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/roles";
import { safeNext } from "@/lib/auth/next-url";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { DemoEntry } from "@/components/auth/demo-entry";

export const metadata = { title: "Sign in · ShootStack" };
// Depends on who is asking and on the environment, never on the build.
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getSession();
  if (user) redirect(safeNext(next, ROLE_HOME[user.role]));
  return (
    <AuthShell eyebrow="SHOOTSTACK · BLR PILOT" title="Sign in." titleLines={["Sign in."]} lede="Enter your mobile number. We will text you a six-digit code."
      aside={process.env.DEMO_MODE === "1" ? <DemoEntry /> : null}>
      <LoginForm next={safeNext(next, "")} />
    </AuthShell>
  );
}
