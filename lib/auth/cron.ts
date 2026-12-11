import { timingSafeEqual } from "node:crypto";

/** Scheduled jobs are called with `Authorization: Bearer $CRON_SECRET`. An unset or weak secret closes them, never opens them. */
export function cronAuthorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const a = Buffer.from(`Bearer ${secret}`), b = Buffer.from(req.headers.get("authorization") ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Outside production a test can set the clock, so time-based rules can be checked without waiting. */
export function cronNow(req: Request): Date {
  const asked = new URL(req.url).searchParams.get("now");
  return process.env.NODE_ENV !== "production" && asked && !Number.isNaN(Date.parse(asked)) ? new Date(asked) : new Date();
}
