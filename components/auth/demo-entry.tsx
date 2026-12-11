"use client";
import * as React from "react";
import { demoSignInAction } from "@/lib/actions/auth";
import { Notice } from "./login-form";

/** Two ruled rows for demos. They sign in through the real code check, with the fixed test code. */
export function DemoEntry() {
  const [busy, setBusy] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  async function go(persona: "renter" | "admin") {
    setBusy(persona); setProblem(null);
    const r = await demoSignInAction(persona).catch(() => ({ ok: false as const, message: "That did not work. Try again." }));
    setBusy(null);
    if (r && !r.ok) setProblem(r.message);
  }
  return (
    <section aria-labelledby="demo-h" className="mt-12 max-w-[520px]" data-demo-entry>
      <h2 id="demo-h" className="mono mb-2 font-normal text-fg-muted">Demo</h2>
      <ul className="border-t border-line">
        {(["renter", "admin"] as const).map((p) => (
          <li key={p}>
            <button type="button" onClick={() => void go(p)} disabled={busy !== null} aria-busy={busy === p || undefined}
              className="group flex min-h-14 w-full items-center justify-between gap-4 border-b border-line text-left transition-colors duration-[var(--t-fast)] hover:text-accent disabled:cursor-wait">
              <span className="display text-2xl">Continue as demo {p}</span>
              <span className="mono">{busy === p ? "Signing in…" : "→"}</span>
            </button>
          </li>
        ))}
      </ul>
      {problem && <div className="mt-3"><Notice>{problem}</Notice></div>}
    </section>
  );
}
