export const PROBLEM_LABEL = { MISSING: "Missing from its bin", DAMAGED: "Damaged at pick", WRONG_COMPONENTS: "Wrong components" } as const;
export type ProblemKind = keyof typeof PROBLEM_LABEL;
