import "server-only";
import { randomInt } from "node:crypto";
import { db } from "./client";
import { planRebuild } from "@/lib/domain/rebuild";
import { itemDepositPaise } from "@/lib/domain/deposit";
import { announce } from "@/lib/services/live";
import { scope } from "@/lib/events";
import type { SessionUser } from "@/lib/auth/session";
import type { Result } from "./bookings";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => "SS-" + Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/**
 * After a house turns an order down, in whole or in part, the renter carries on from where they were: a fresh draft in the
 * same house, built from the same brief. "rebuild" keeps what is still free; "swap" replaces only the turned-down lines.
 * The original order is left exactly as it is.
 */
export async function rebuildFrom(user: SessionUser, bookingId: string, mode: "rebuild" | "swap"): Promise<Result<{ briefId: string; unmatched: number }>> {
  if (user.role !== "CREATOR") return { ok: false, message: "You do not have access to do that." };
  const b = await db.booking.findFirst({
    where: { id: bookingId, creatorId: user.id }, // ownership in the query
    include: { brief: true, items: { include: { item: true } } },
  });
  if (!b) return { ok: false, message: "We could not find that order." };
  const partlyApproved = ["APPROVED", "FUNDED"].includes(b.status) && b.items.some((l) => l.lineStatus === "REJECTED") && b.items.some((l) => l.lineStatus === "APPROVED");
  if (mode === "rebuild" && b.status !== "REJECTED") return { ok: false, message: "Only an order the house turned down can be rebuilt." };
  if (mode === "swap" && !partlyApproved) return { ok: false, message: "There is nothing to swap on this order." };

  const pool = await db.item.findMany({ where: { houseId: b.houseId, status: "AVAILABLE" } });
  const plan = planRebuild(
    b.items.map((l) => ({ itemId: l.itemId, category: l.item.category, lineStatus: l.lineStatus, available: l.item.status === "AVAILABLE" })),
    pool.map((i) => ({ id: i.id, category: i.category, dayRatePaise: i.dayRateInrPaise, name: i.name })), mode,
  );
  if (plan.itemIds.length === 0) return { ok: false, message: "The house has nothing similar free right now. Try again soon." };

  return db.$transaction(async (tx) => {
    const items = pool.filter((i) => plan.itemIds.includes(i.id));
    const brief = await tx.brief.create({ data: { creatorId: user.id, shootType: b.brief?.shootType ?? "product", notes: b.brief?.notes ?? null, status: "KIT_SENT" } });
    const booking = await tx.booking.create({
      data: {
        code: newCode(), creatorId: user.id, houseId: b.houseId, briefId: brief.id, status: "DRAFT",
        items: { create: items.map((i) => ({ itemId: i.id, dayRatePaise: i.dayRateInrPaise, depositPaise: itemDepositPaise({ type: i.depositRuleType, amount: i.depositRuleAmount } as never, i.valueInrPaise) })) },
      },
    });
    await tx.auditLog.create({ data: { actorId: user.id, action: mode === "swap" ? "kit.swap_after_partial" : "kit.rebuild", entity: "Booking", entityId: booking.id, after: { from: b.id, items: items.length, unmatched: plan.unmatched.length } } });
    await announce(tx, [scope.user(user.id)]);
    return { ok: true as const, briefId: brief.id, unmatched: plan.unmatched.length };
  });
}
