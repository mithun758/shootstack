import { NextResponse } from "next/server";
import { cronAuthorised, cronNow } from "@/lib/auth/cron";
import { runPickupReminders } from "@/lib/db/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function run(req: Request) {
  if (!cronAuthorised(req)) return NextResponse.json({ ok: false }, { status: 401 });
  const now = cronNow(req);
  try {
    return NextResponse.json({ ok: true, now: now.toISOString(), ...(await runPickupReminders(now)) });
  } catch (e) {
    console.error("reminders job failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

// Vercel Cron sends GET with the secret as a bearer token. POST is for manual runs.
export const GET = run;
export const POST = run;
