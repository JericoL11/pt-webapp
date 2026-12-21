import type { AppRole } from "@/lib/dal/permissions"

export const ROLE_VALUES = ["admin", "manager", "service_admin", "staff"] as const satisfies readonly AppRole[]

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  manager: "Manager",
  service_admin: "Service Admin",
  staff: "Staff",
}

/** One line per role for the registration and role forms. */
export const ROLE_HELP: Record<AppRole, string> = {
  admin: "Everything, including users, roles and transaction logs.",
  manager: "Operations and reports. No user accounts, no mechanics.",
  service_admin: "Workshop operations, mechanics and helpers, customer VIP, reports.",
  staff: "Data entry and their own schedule. No reports.",
}

export function isRole(value: unknown): value is AppRole {
  return typeof value === "string" && (ROLE_VALUES as readonly string[]).includes(value)
}
