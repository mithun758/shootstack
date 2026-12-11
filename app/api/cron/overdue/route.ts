import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runOverdueCheck } from "@/lib/db/overdue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 16) return false; // an unset or weak secret means the job is closed, never open
  const a = Buffer.from(`Bearer ${secret}`), b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function run(req: Request) {
  if (!authorised(req)) return NextResponse.json({ ok: false }, { status: 401 });
  // Outside production a test can set the clock, so lateness can be checked without waiting.
  const asked = new URL(req.url).searchParams.get("now");
  const now = process.env.NODE_ENV !== "production" && asked && !Number.isNaN(Date.parse(asked)) ? new Date(asked) : new Date();
  try {
    return NextResponse.json({ ok: true, now: now.toISOString(), ...(await runOverdueCheck(now)) });
  } catch (e) {
    console.error("overdue check failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

// Vercel Cron sends GET with the secret as a bearer token. POST is for manual runs.
export const GET = run;
export const POST = run;
