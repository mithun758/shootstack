import "server-only";
import { db } from "./client";
import { BUCKETS, storage } from "@/lib/services/storage";
import { shotOf } from "./handovers";

export async function listPassports(houseId: string) {
  const items = await db.item.findMany({ relationLoadStrategy: "join", where: { houseId, status: { not: "RETIRED" } }, orderBy: [{ category: "asc" }, { name: "asc" }], select: { id: true, name: true, serial: true, category: true, status: true, passport: { orderBy: { createdAt: "desc" }, select: { kind: true, payload: true, createdAt: true } } } });
  return items.map((i) => {
    const last = i.passport[0];
    const handovers = i.passport.filter((e) => e.kind === "HANDOVER");
    const lastCondition = [...handovers].map((e) => (e.payload as { phase?: string; condition?: string })).find((p) => p.phase === "RETURN")?.condition ?? null;
    return { id: i.id, name: i.name, serial: i.serial, category: i.category, status: i.status, entries: i.passport.length, defects: i.passport.filter((e) => e.kind === "DEFECT").length, lastAt: last?.createdAt.toISOString() ?? null, lastReturnCondition: lastCondition as "OK" | "DAMAGED" | null };
  });
}

export interface PassportEntryView {
  id: string; kind: "HANDOVER" | "DEFECT" | "REPAIR" | "TIP"; at: string; bookingCode: string | null;
  phase: "PICKUP" | "RETURN" | null; condition: "OK" | "DAMAGED" | null; renterName: string | null; notes: string | null; missing: string[];
  description: string | null; deductedPaise: number | null; photos: { path: string; url: string | null; shot: string | null }[];
}

/** One item's full history, newest first, with photos signed for a few minutes. Scoped to the house in the query. */
export async function getPassport(houseId: string, itemId: string) {
  const item = await db.item.findFirst({ relationLoadStrategy: "join", where: { id: itemId, houseId }, include: { passport: { orderBy: { createdAt: "desc" } } } });
  if (!item) return null;
  const paths = item.passport.flatMap((e) => ((e.payload as { photoPaths?: string[]; evidencePaths?: string[] }).photoPaths ?? (e.payload as { evidencePaths?: string[] }).evidencePaths ?? []));
  const urls = paths.length ? await storage.signedUrls(BUCKETS.conditionPhotos, [...new Set(paths)]).catch(() => ({}) as Record<string, string>) : {};
  const entries: PassportEntryView[] = item.passport.map((e) => {
    const p = e.payload as Record<string, unknown>;
    const ph = ((p.photoPaths ?? p.evidencePaths ?? []) as string[]).map((path) => ({ path, url: urls[path] ?? null, shot: shotOf(path) }));
    return {
      id: e.id, kind: e.kind, at: (p.at as string) ?? e.createdAt.toISOString(), bookingCode: (p.bookingCode as string) ?? null,
      phase: (p.phase as "PICKUP" | "RETURN") ?? null, condition: (p.condition as "OK" | "DAMAGED") ?? null, renterName: (p.renterName as string) ?? null,
      notes: (p.notes as string) ?? null, missing: (p.missing as string[]) ?? [], description: (p.description as string) ?? null, deductedPaise: (p.deductedPaise as number) ?? null, photos: ph,
    };
  });
  return { item: { id: item.id, name: item.name, serial: item.serial, category: item.category }, entries };
}
