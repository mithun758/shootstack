import { NextResponse } from "next/server";
import { devAuthEnabled } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Development only: what the console WhatsApp adapter has "sent", newest last. Numbers are already masked. */
export async function GET() {
  if (!devAuthEnabled()) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true, messages: (globalThis.__whatsappDev ?? []).slice(-50) });
}
