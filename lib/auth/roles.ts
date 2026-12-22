import type { AppRole } from "@/lib/dal/permissions"

/** The office roles: the choices on the registration and role forms. */
export const ROLE_VALUES = ["admin", "manager", "service_admin", "staff"] as const satisfies readonly AppRole[]

/** Every role, for lists and filters. "mechanic" is never chosen: a mechanic's or helper's login always has it. */
export const ALL_ROLE_VALUES = [...ROLE_VALUES, "mechanic"] as const satisfies readonly AppRole[]

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Admin",
  manager: "Manager",
  service_admin: "Service Admin",
  staff: "Staff",
  mechanic: "Mechanic",
}

/** One line per role for the registration and role forms. */
export const ROLE_HELP: Record<AppRole, string> = {
  admin: "Everything, including users, roles and transaction logs.",
  manager: "Operations and reports. No user accounts, no mechanics.",
  service_admin: "Workshop operations, mechanics and helpers, customer VIP, reports.",
  staff: "Data entry and their own schedule. No reports.",
  mechanic: "Their own tasks only: complete them with a service note.",
}

export function isRole(value: unknown): value is AppRole {
  return typeof value === "string" && (ROLE_VALUES as readonly string[]).includes(value)
}
