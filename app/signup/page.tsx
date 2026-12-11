import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { ROLE_HOME } from "@/lib/auth/roles";
import { SignupForm } from "@/components/creator/signup-form";

export const metadata = { title: "Sign up · ShootStack" };

export default async function Signup() {
  const user = await getSession();
  if (user) redirect(ROLE_HOME[user.role]);
  return (
    <main className="min-h-dvh bg-canvas text-ink"><div className="mx-auto max-w-[480px] px-4 py-12 md:px-6">
      <p className="font-heading text-base font-semibold">ShootStack</p>
      <h1 className="mt-8 text-2xl md:text-3xl">Create your account</h1>
      <p className="mt-2 text-ink-2">Book pro gear for your next shoot. We check your ID first, usually within a day.</p>
      <div className="mt-8"><SignupForm /></div>
    </div></main>
  );
}
