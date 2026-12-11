import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/roles";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/creator/signup-form";

export const metadata = { title: "Sign up · ShootStack" };
export const dynamic = "force-dynamic";

export default async function Signup() {
  const user = await getSession();
  if (user) redirect(ROLE_HOME[user.role]);
  return (
    <AuthShell eyebrow="SHOOTSTACK · RENTERS" title="Sign up." titleLines={["Sign up."]} lede="Book pro gear for your next shoot. We check your ID first, usually within a day.">
      <SignupForm />
    </AuthShell>
  );
}
