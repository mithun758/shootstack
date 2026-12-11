import { NextResponse } from "next/server";
import { handleWebhook } from "@/lib/db/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Razorpay calls this. The signature is checked against the exact raw body before anything else happens. */
export async function POST(req: Request) {
  const raw = await req.text(); // not req.json(): the signature covers these exact bytes
  try {
    const r = await handleWebhook(raw, req.headers.get("x-razorpay-signature"), req.headers.get("x-razorpay-event-id"));
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    console.error("webhook failed", e instanceof Error ? e.message : "unknown"); // never the body: it carries payment details
    return NextResponse.json({ ok: false, result: "error" }, { status: 500 }); // a 5xx makes Razorpay retry
  }
}
