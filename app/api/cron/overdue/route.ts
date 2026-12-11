import { NextResponse } from "next/server";
import { cronAuthorised, cronNow } from "@/lib/auth/cron";
import { runOverdueCheck } from "@/lib/db/overdue";
import { flushOutbox } from "@/lib/services/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run(req: Request) {
  if (!cronAuthorised(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const now = cronNow(req);
  try {
    const run = await runOverdueCheck(now);
    const flushed = await flushOutbox(); // any WhatsApp message still waiting goes out with each run
    return NextResponse.json({ ok: true, now: now.toISOString(), ...run, flushed });
  } catch (e) {
    console.error("overdue job failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

// Vercel Cron sends GET with the secret as a bearer token. POST is for manual runs.
export const GET = run;
export const POST = run;
