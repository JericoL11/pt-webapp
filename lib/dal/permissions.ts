import type { Database } from "@/lib/supabase/database.types"

export type AppRole = Database["public"]["Enums"]["app_role"]

/** The office roles. A mechanic login is not one of them: it sees only its own tasks (see the Scheduler entries). */
const ALL: AppRole[] = ["admin", "manager", "service_admin", "staff"]
const BACK_OFFICE: AppRole[] = ["admin", "manager", "service_admin"]
/** The office roles plus the login of a mechanic or helper. */
const WITH_MECHANIC: AppRole[] = [...ALL, "mechanic"]

/**
 * What each role may do. This is the single source of truth for the UI (hide what a role
 * cannot use) and for requireRole(rolesFor(...)) in pages and Server Actions.
 * It mirrors the permissions table in the blueprint and the RLS policies in
 * supabase/migrations; RLS is the one that must never be missing.
 */
export const PERMISSIONS = {
  // Administration (Admin only)
  "users.manage": ["admin"],
  "employees.office.manage": ["admin"],
  "auditLogs.view": ["admin"],
  "updates.view": ["admin"], // the changes shown to the client (System updates)
  "designSystem.view": ["admin"], // the living style reference (/design-system)

  // Mechanics and helpers: everyone reads; Admin and Service Admin add and edit
  "mechanics.view": ALL,
  "mechanics.manage": ["admin", "service_admin"],

  // Customers and fleet
  "customers.view": ALL,
  "customers.edit": ALL, // create and edit
  "customers.delete": BACK_OFFICE, // soft delete
  "customers.vip": ["admin", "service_admin"],

  // Vehicle brands: back office keeps the list; everyone who edits a vehicle chooses from it
  "vehicleBrands.manage": BACK_OFFICE,
  "vehicleTypes.manage": BACK_OFFICE,

  // Repair orders and payments
  "repairOrders.view": ALL,
  "repairOrders.edit": ALL, // create and edit while pending
  "repairOrders.delete": BACK_OFFICE,
  "repairOrders.complete": ALL,
  "repairOrders.cancel": BACK_OFFICE, // a finished order is final: there is no reopen
  "repairOrders.discount": BACK_OFFICE,
  "repairOrders.costs": BACK_OFFICE, // costs such as mechanic overtime, so they stay out of Staff's browser
  "payments.edit": ALL,
  "payments.delete": BACK_OFFICE,

  // Expenses: everyone creates; Admin, Manager and Service Admin edit
  "expenses.view": ALL, // Staff see only their own (RLS)
  "expenses.create": ALL,
  "expenses.edit": BACK_OFFICE,
  "expenses.complete": BACK_OFFICE,
  "expenses.overtime": ["admin", "service_admin"], // add and edit overtime, and see its hours and rate (pay)
  "expenses.cancel": BACK_OFFICE, // also reopen
  // Receipts: anyone who can see a pending expense adds a file; back office removes one.
  "expenseAttachments.add": ALL,
  "expenseAttachments.remove": BACK_OFFICE,

  // Scheduler
  "scheduler.view": WITH_MECHANIC, // Staff and mechanics see only their own tasks (RLS)
  "scheduler.assign": BACK_OFFICE,
  "scheduler.completeAny": BACK_OFFICE, // Staff and mechanics can only complete their own task
  "scheduler.cancel": BACK_OFFICE, // also reopen

  // Reports, profit figures and Excel export
  "reports.view": BACK_OFFICE,
  "reports.export": BACK_OFFICE,

  // The History tab on a record (Staff see the records they can open)
  "activity.view": WITH_MECHANIC,

  // Every signed-in user
  "settings.own": WITH_MECHANIC,
  "dashboard.view": ALL, // a mechanic's home is their own tasks (/scheduler)
} as const satisfies Record<string, readonly AppRole[]>

export type Permission = keyof typeof PERMISSIONS

/** True when the role may do this. Hides UI only; the server and RLS enforce it. */
export function can(role: AppRole | null | undefined, permission: Permission): boolean {
  if (!role) return false
  return (PERMISSIONS[permission] as readonly AppRole[]).includes(role)
}

/** The roles allowed to do this, for requireRole(rolesFor("users.manage")). */
export function rolesFor(permission: Permission): AppRole[] {
  return [...PERMISSIONS[permission]]
}
