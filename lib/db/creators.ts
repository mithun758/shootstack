import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./client";
import { BUCKETS, storage } from "@/lib/services/storage";
import { DOC_MAX_BYTES, sniffDocument } from "@/lib/validation/creator";
import { bookingEligibility } from "@/lib/domain/eligibility";
import type { Result } from "./bookings";
import { emit } from "@/lib/services/emit";
import type { SessionUser } from "@/lib/auth/session";

const fail = (message: string, field?: string): { ok: false; message: string; field?: string } => ({ ok: false, message, field });

/** Validates a document by its bytes, stores it in a private bucket and returns its path. */
export async function storeDocument(bucket: "id-documents" | "briefs", ownerId: string, file: File): Promise<{ ok: true; path: string } | { ok: false; message: string }> {
  if (file.size === 0) return fail("That file is empty");
  if (file.size > DOC_MAX_BYTES) return fail("That file is too large. Try one under 5 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffDocument(bytes);
  if (!kind) return fail("Use a JPEG, PNG, WebP or PDF file");
  const path = `creators/${ownerId}/${randomUUID()}.${kind.ext}`;
  await storage.upload(bucket, path, bytes, kind.type);
  return { ok: true, path };
}

export async function createCreatorAccount(input: { name: string; dob: Date; phone: string; socialHandle: string; whatsappOptIn?: boolean }, idFile: File) {
  const existing = await db.user.findUnique({ where: { phone: input.phone }, select: { id: true } });
  if (existing) return fail("That number already has an account. Sign in instead", "phone");

  const userId = randomUUID();
  const doc = await storeDocument(BUCKETS.idDocuments, userId, idFile);
  if (!doc.ok) return fail(doc.message, "idDocument");
  try {
    // KYC always starts PENDING. Nothing from the client can change that.
    const user = await db.user.create({
      data: { id: userId, phone: input.phone, role: "CREATOR", whatsappOptIn: input.whatsappOptIn === true, creator: { create: { name: input.name, dob: input.dob, socialHandle: input.socialHandle, idDocumentPath: doc.path, kycStatus: "PENDING" } } },
    });
    await db.auditLog.create({ data: { actorId: user.id, action: "creator.signup", entity: "CreatorProfile", entityId: user.id } });
    await db.$transaction((tx) => emit(tx, "renter.signed_up", { renterId: user.id, renterName: input.name })); // every house admin sees the new row, and the badge
    return { ok: true as const, userId: user.id };
  } catch (e) {
    await storage.remove(BUCKETS.idDocuments, [doc.path]).catch(() => {});
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return fail("That number already has an account. Sign in instead", "phone");
    throw e;
  }
}

export async function createBrief(user: SessionUser, input: { shootType: string; notes: string | null }, file: File | null): Promise<Result<{ briefId: string }>> {
  if (user.role !== "CREATOR") return fail("You do not have access to do that.");
  const eligible = bookingEligibility(user.creator?.kycStatus);
  if (!eligible.ok) return fail(eligible.message);
  let filePath: string | null = null;
  if (file && file.size > 0) {
    const doc = await storeDocument(BUCKETS.briefs, user.id, file);
    if (!doc.ok) return fail(doc.message);
    filePath = doc.path;
  }
  const brief = await db.brief.create({ data: { creatorId: user.id, shootType: input.shootType, notes: input.notes, filePath } });
  return { ok: true, briefId: brief.id };
}

// ───────────────────────── Ops: KYC queue ─────────────────────────

export async function listKycQueue() {
  const rows = await db.creatorProfile.findMany({ relationLoadStrategy: "join", where: { kycStatus: "PENDING" }, include: { user: { select: { phone: true, createdAt: true } } }, orderBy: { user: { createdAt: "asc" } } });
  const urls = await storage.signedUrls(BUCKETS.idDocuments, rows.flatMap((r) => (r.idDocumentPath ? [r.idDocumentPath] : []))).catch(() => ({}) as Record<string, string>);
  return rows.map((r) => ({ userId: r.userId, name: r.name, handle: r.socialHandle, phone: r.user.phone, dob: r.dob, createdAt: r.user.createdAt, idUrl: r.idDocumentPath ? urls[r.idDocumentPath] ?? null : null, idIsPdf: r.idDocumentPath?.endsWith(".pdf") ?? false }));
}

export async function decideKyc(actor: SessionUser, creatorId: string, decision: "ACTIVE" | "REJECTED", reason?: string): Promise<Result> {
  // Platform ops and house admins check IDs. Nobody else can.
  if (actor.role !== "OPS" && actor.role !== "HOUSE_ADMIN") return fail("You do not have access to do that.");
  if (decision === "REJECTED" && !(reason ?? "").trim()) return fail("Say why, so they know what to fix.");
  return db.$transaction(async (tx) => {
    const r = await tx.creatorProfile.updateMany({ where: { userId: creatorId, kycStatus: "PENDING" }, data: { kycStatus: decision, kycReviewedBy: actor.id, kycRejectionReason: decision === "REJECTED" ? reason!.trim().slice(0, 300) : null } });
    if (r.count !== 1) return fail("That account has already been reviewed.");
    await tx.auditLog.create({ data: { actorId: actor.id, action: decision === "ACTIVE" ? "kyc.activate" : "kyc.reject", entity: "CreatorProfile", entityId: creatorId, after: decision === "REJECTED" ? { reason: reason!.trim() } : undefined } });
    await emit(tx, decision === "ACTIVE" ? "kyc.approved" : "kyc.rejected", { renterId: creatorId }, decision === "REJECTED" ? { reason: reason!.trim() } : {});
    return { ok: true as const };
  });
}

/** A rejected renter sends a new ID. It goes back to PENDING, the reason is cleared, and the admins see a new row. */
export async function resubmitId(user: SessionUser, file: File): Promise<Result> {
  if (user.role !== "CREATOR" || !user.creator) return fail("You do not have access to do that.");
  if (user.creator.kycStatus !== "REJECTED") return fail("Your ID is already with us.");
  const doc = await storeDocument(BUCKETS.idDocuments, user.id, file);
  if (!doc.ok) return fail(doc.message);
  const old = user.creator.idDocumentPath;
  await db.$transaction(async (tx) => {
    await tx.creatorProfile.update({ where: { userId: user.id }, data: { idDocumentPath: doc.path, kycStatus: "PENDING", kycRejectionReason: null, kycReviewedBy: null } });
    await tx.auditLog.create({ data: { actorId: user.id, action: "kyc.resubmit", entity: "CreatorProfile", entityId: user.id } });
    await emit(tx, "renter.signed_up", { renterId: user.id, renterName: user.creator!.name });
  });
  if (old) await storage.remove(BUCKETS.idDocuments, [old]).catch(() => {});
  return { ok: true };
}
