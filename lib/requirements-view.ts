import type { Origin, Resolved } from "@/lib/domain/requirements";

export type RowKey = "shootType" | "dates" | "days" | "city" | "setting" | "items" | "budget" | "crew" | "deliverables";
export interface RequirementRow { key: RowKey; label: string; value: string; origin: Origin }

const CAT_PLURAL: Record<string, [string, string]> = { CAMERA: ["camera", "cameras"], LENS: ["lens", "lenses"], LIGHTING: ["light", "lights"], GIMBAL: ["gimbal", "gimbals"], AUDIO: ["audio item", "audio items"] };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (k: string) => `${Number(k.slice(8, 10))} ${MON[Number(k.slice(5, 7)) - 1]}`;
export const inr = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

export function itemsLabel(items: Resolved["items"]["value"]): string {
  return items.map((i) => `${i.qty} ${CAT_PLURAL[i.category]?.[i.qty === 1 ? 0 : 1] ?? i.category.toLowerCase()}`).join(" · ") || "Nothing specific";
}

/** The resolved requirements as rows: label, value and where the value came from. */
export function requirementRows(r: Resolved, typeLabel: (t: string | null) => string): RequirementRow[] {
  const d = r.dates.value;
  const deliv = `${{ photo: "Photo", video: "Video", both: "Photo and video" }[r.deliverableKind.value]}${r.resolution.value ? ` · ${r.resolution.value}` : ""}`;
  const delivOrigin = r.deliverableKind.origin === "ENTERED" || r.resolution.origin === "ENTERED" ? "ENTERED" : r.deliverableKind.origin === "FROM_BRIEF" || r.resolution.origin === "FROM_BRIEF" ? "FROM_BRIEF" : "ASSUMED";
  return [
    { key: "shootType", label: "Shoot type", value: typeLabel(r.shootType.value), origin: r.shootType.origin },
    { key: "dates", label: "Dates", value: d ? `${day(d.pickup)} – ${day(d.return)}` : "Pick them on the next step", origin: r.dates.origin },
    { key: "days", label: "Days", value: `${r.days.value} ${r.days.value === 1 ? "day" : "days"}`, origin: r.days.origin },
    { key: "city", label: "Location", value: `${r.city.value}${r.setting.value ? ` · ${r.setting.value}` : ""}`, origin: r.city.origin === "ASSUMED" && r.setting.origin !== "ASSUMED" ? r.setting.origin : r.city.origin },
    { key: "items", label: "Gear", value: itemsLabel(r.items.value), origin: r.items.origin },
    { key: "budget", label: "Budget cap", value: r.budgetPaise.value ? inr(r.budgetPaise.value) : "No cap", origin: r.budgetPaise.origin },
    { key: "crew", label: "Crew", value: `${r.crew.value}`, origin: r.crew.origin },
    { key: "deliverables", label: "Deliverables", value: deliv, origin: delivOrigin },
  ];
}

export const ORIGIN_LABEL: Record<Origin, string> = { ENTERED: "ENTERED", FROM_BRIEF: "FROM BRIEF", ASSUMED: "ASSUMED" };
