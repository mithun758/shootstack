import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { devAuthEnabled } from "@/lib/auth/session";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { devSignIn } from "@/lib/actions/auth";
import type { Role } from "@prisma/client";

const ORDER: Role[] = ["CREATOR", "HOUSE_ADMIN", "WAREHOUSE", "OPS", "AGENCY"];

// Depends on the environment and the database, never on the build.
export const dynamic = "force-dynamic";

export default async function Login() {
  if (!devAuthEnabled()) notFound();
  const users = await db.user.findMany({ include: { creator: true, house: true }, orderBy: { phone: "asc" } });
  return (
    <main className="min-h-dvh bg-canvas text-ink"><div className="mx-auto max-w-[720px] px-4 py-12 md:px-6">
      <h1 className="text-2xl md:text-3xl">Sign in to ShootStack</h1>
      <p className="mt-2 text-ink-2">Development sign-in. Pick a seeded account to see its home. Phone OTP comes later.</p>
      <p className="mt-2 text-sm text-ink-2">New creator? <a href="/signup" className="font-medium text-ink underline underline-offset-4">Create an account</a></p>
      <div className="mt-8 space-y-8">
        {ORDER.map((role) => (
          <section key={role} aria-labelledby={`r-${role}`}>
            <h2 id={`r-${role}`} className="mb-3 text-xs font-medium uppercase tracking-wide text-ink-2">{ROLE_LABEL[role]}</h2>
            <ul className="grid gap-2">
              {users.filter((u) => u.role === role).map((u) => (
                <li key={u.id}>
                  <form action={devSignIn}>
                    <input type="hidden" name="userId" value={u.id} />
                    <button className="flex min-h-11 w-full items-center justify-between rounded-control border border-line bg-surface px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-elevated">
                      <span>
                        <span className="block font-medium">{u.creator?.name ?? u.house?.name ?? ROLE_LABEL[role]}</span>
                        <span className="block text-xs text-ink-2">{u.creator ? `KYC ${u.creator.kycStatus.toLowerCase()}` : u.house ? "House account" : "Platform account"}</span>
                      </span>
                      <span className="font-mono text-xs text-ink-2">{u.phone.slice(0, 5)}••••{u.phone.slice(-3)}</span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div></main>
  );
}
