import type { Role } from "@prisma/client";

export const ROLE_HOME: Record<Role, string> = {
  CREATOR: "/shoots",
  HOUSE_ADMIN: "/orders",
  WAREHOUSE: "/scan",
  OPS: "/kyc-queue",
  AGENCY: "/agency",
  INVENTORY: "/inventory/images/review",
};

export const ROLE_LABEL: Record<Role, string> = {
  CREATOR: "Creator",
  HOUSE_ADMIN: "Rental house",
  WAREHOUSE: "Warehouse",
  OPS: "Platform ops",
  AGENCY: "Agency",
  INVENTORY: "Inventory",
};
