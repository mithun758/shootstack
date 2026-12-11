import "server-only";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { requiredShots, MAX_PHOTOS_PER_HANDOVER } from "@/lib/domain/handover";
import { lateBlocks } from "@/lib/domain/lateFees";
import { percentOfRoundedToRupee } from "@/lib/domain/money";
import { REMINDER_HOUR_IST } from "@/lib/domain/reminders";
import { isAdult } from "@/lib/domain/age";
import { DOC_MAX_BYTES } from "@/lib/validation/creator";
import { CATALOGUE, HOUSES_LIVE, TEMPLATES } from "@/prisma/demo-world";

export interface SpecFact { label: string; value: string; demo?: boolean }

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const schema = read("prisma/schema.prisma");
const enumCount = (name: string) => {
  const m = schema.match(new RegExp(`enum ${name} \\{([^}]*)\\}`));
  if (!m) throw new Error(`enum ${name} not found in the schema`);
  return m[1].split("\n").map((l) => l.trim()).filter(Boolean).length;
};
const schemaDefault = (field: string) => {
  const m = schema.match(new RegExp(`${field}\\s+Int\\s+@default\\((\\d+)\\)`));
  if (!m) throw new Error(`default for ${field} not found in the schema`);
  return Number(m[1]);
};
const migrations = readdirSync(join(root, "prisma/migrations")).filter((d) => !d.endsWith(".toml")).map((d) => read(`prisma/migrations/${d}/migration.sql`)).join("\n");
const sourceConst = (file: string, name: string) => {
  const m = read(file).match(new RegExp(`${name}\\s*=\\s*(\\d+)`));
  if (!m) throw new Error(`${name} not found in ${file}`);
  return Number(m[1]);
};

/**
 * Every fact is read from the code, the schema or the migrations when the page is built, and
 * tests/unit/spec-facts.test.ts pins the values. Nothing here is a claim we have not built.
 */
export function specFacts(): { left: SpecFact[]; right: SpecFact[] } {
  const r = new Date("2026-12-01T10:00:00Z");
  const min = (m: number) => new Date(r.getTime() + m * 60_000);
  const shots = ["CAMERA", "LENS", "LIGHTING", "GIMBAL", "AUDIO"].map((c) => requiredShots(c).length);
  const grace = schemaDefault("lateGraceMinutes");
  const block = lateBlocks(r, min(grace + 1), grace) === 1 && lateBlocks(r, min(24 * 60), grace) === 1 && lateBlocks(r, min(24 * 60 + 1), grace) === 2 ? 24 : NaN;
  const adultAge = [16, 17, 18, 19].find((y) => isAdult(new Date(Date.UTC(2026 - y, 0, 1)), new Date("2026-01-01T00:00:00Z")))!;
  const paiseInts = (schema.match(/\w+Paise\s+Int\b/g) ?? []).length;
  const allPaiseFields = (schema.match(/\w+Paise\s+\w+/g) ?? []).length;

  const left: SpecFact[] = [
    { label: "Photos per handover, minimum", value: String(Math.min(...shots)) },
    { label: "Photos per handover, maximum", value: String(MAX_PHOTOS_PER_HANDOVER) },
    { label: "Buffer after each return", value: `${schemaDefault("bufferHours")} H` },
    { label: "Late-fee grace", value: `${grace} MIN` },
    { label: "Late-fee block", value: `${block} H` },
    { label: "Deposit states", value: String(enumCount("DepositStatus")) },
    { label: "Booking states", value: String(enumCount("BookingStatus")) },
    { label: "Deposit rounding", value: percentOfRoundedToRupee(1_000_200, 25) === 250_100 ? "WHOLE ₹, HALF UP" : "UNVERIFIED" },
    { label: "Money stored as", value: paiseInts === allPaiseFields ? "INTEGER PAISE" : "UNVERIFIED" },
    { label: "Overlapping bookings", value: /EXCLUDE USING gist/i.test(migrations) ? "BLOCKED IN THE DATABASE" : "UNVERIFIED" },
    { label: "Pickup reminder", value: `${String(REMINDER_HOUR_IST).padStart(2, "0")}:00 IST, DAY BEFORE` },
    { label: "Times stored in UTC, shown in", value: /Asia\/Kolkata/.test(read("lib/domain/time.ts")) && /Timestamptz/.test(schema) ? "IST" : "UNVERIFIED" },
  ];
  const right: SpecFact[] = [
    { label: "ID document link lasts", value: `${sourceConst("lib/services/storage.ts", "SIGNED_URL_SECONDS") / 60} MIN` },
    { label: "Upload limit", value: `${DOC_MAX_BYTES / 1024 / 1024} MB` },
    { label: "Minimum renter age", value: String(adultAge) },
    { label: "Payment webhook signature", value: /createHmac\("sha256"/.test(read("lib/services/payments/signature.ts")) ? "HMAC SHA-256" : "UNVERIFIED" },
    { label: "Duplicate webhooks", value: /model WebhookEvent/.test(schema) ? "IGNORED" : "UNVERIFIED" },
    { label: "Passport entries", value: /passport_append_only/.test(migrations) ? "APPEND ONLY" : "UNVERIFIED" },
    { label: "Scan time comes from", value: /scannedAt\s+DateTime\s+@default\(now\(\)\)/.test(schema) ? "THE SERVER CLOCK" : "UNVERIFIED" },
    { label: "Notification channels", value: String(enumCount("Channel")) },
    { label: "WhatsApp send attempts", value: String(sourceConst("lib/services/notifications.ts", "MAX_ATTEMPTS")) },
    { label: "Kit templates", value: String(Object.keys(TEMPLATES).length) },
    { label: "Items in the demo catalogue", value: String(CATALOGUE.length), demo: true },
    { label: "Rental houses in the demo", value: String(HOUSES_LIVE), demo: true },
  ];
  return { left, right };
}
