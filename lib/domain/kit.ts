export interface TemplateLine { category: string; qty: number }
export interface Candidate { id: string; category: string; name: string; status: string }

/**
 * First pass of a kit for ops to adjust (concierge). Picks available items per category in a
 * stable order and reports what the house cannot cover. Never picks the same item twice.
 */
export function suggestKit(lines: TemplateLine[], items: Candidate[]): { pickedIds: string[]; missing: TemplateLine[] } {
  const pickedIds: string[] = [];
  const missing: TemplateLine[] = [];
  for (const line of lines) {
    const pool = items
      .filter((i) => i.category === line.category && i.status === "AVAILABLE" && !pickedIds.includes(i.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    const take = pool.slice(0, Math.max(0, line.qty));
    pickedIds.push(...take.map((i) => i.id));
    if (take.length < line.qty) missing.push({ category: line.category, qty: line.qty - take.length });
  }
  return { pickedIds, missing };
}
