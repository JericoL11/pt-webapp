import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { countBy, LIST_MAX_ROWS, LIST_PAGE_SIZE } from "@/lib/search-params"
import { POSITION_VALUES, type FieldPosition } from "./mechanics.schema"

// The shop has tens of mechanics and helpers, not thousands: read once, then filter and cut to the requested size.
const MAX_ROWS = LIST_MAX_ROWS

export type MechanicRow = {
  id: string
  employeeNo: string
  fullName: string
  position: FieldPosition
  phone: string | null
  hireDate: string | null
  isActive: boolean
  /** Only filled for roles that manage mechanics; null for everyone else (never sent to their browser). */
  dailyRate: number | null
}

export type MechanicFilters = { q?: string; position?: FieldPosition; status?: "active" | "inactive"; limit?: number }

/** Mechanics and helpers (field employees). Everyone signed in may read; pay is for Admin and Service Admin only. */
export async function listMechanics(filters: MechanicFilters) {
  const user = await requireRole(rolesFor("mechanics.view"))
  const canManage = can(user.role, "mechanics.manage")
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_no, first_name, last_name, field_position, phone, hire_date, is_active")
    .eq("employee_type", "field")
    .is("deleted_at", null)
    .order("employee_no")
    .limit(MAX_ROWS)
  if (error) throw new Error(`Could not load mechanics: ${error.message}`)

  // Pay is read in a second query, and only for the roles that may see it.
  const rates = new Map<string, number | null>()
  if (canManage) {
    const { data: pay, error: payError } = await supabase
      .from("employees")
      .select("id, daily_rate")
      .eq("employee_type", "field")
      .is("deleted_at", null)
      .limit(MAX_ROWS)
    if (payError) throw new Error(`Could not load mechanics: ${payError.message}`)
    for (const row of pay) rates.set(row.id, row.daily_rate)
  }

  let rows: MechanicRow[] = data.map((e) => ({
    id: e.id,
    employeeNo: e.employee_no,
    fullName: `${e.first_name} ${e.last_name}`.trim(),
    // The database guarantees a position for every field employee.
    position: e.field_position as FieldPosition,
    phone: e.phone,
    hireDate: e.hire_date,
    isActive: e.is_active,
    dailyRate: rates.get(e.id) ?? null,
  }))

  const q = filters.q?.trim().toLowerCase()
  if (q) rows = rows.filter((r) => [r.employeeNo, r.fullName, r.phone].some((v) => v?.toLowerCase().includes(q)))
  if (filters.position && POSITION_VALUES.includes(filters.position)) rows = rows.filter((r) => r.position === filters.position)
  // The status cards count the rows that match everything except the status filter (see StatusCards).
  const counts = countBy(rows.map((r) => (r.isActive ? "active" : "inactive")))
  if (filters.status === "active") rows = rows.filter((r) => r.isActive)
  if (filters.status === "inactive") rows = rows.filter((r) => !r.isActive)

  const total = rows.length
  return { counts, rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE), total, canManage }
}

export type MechanicDetails = {
  id: string
  employeeNo: string
  firstName: string
  lastName: string
  position: FieldPosition
  phone: string
  email: string
  hireDate: string
  dailyRate: string
  isActive: boolean
  /** The login name, when the mechanic has one. Only Admin can read it. */
  username: string | null
}

/** One mechanic for the edit form. Null when it does not exist. */
export async function getMechanic(id: string): Promise<MechanicDetails | null> {
  await requireRole(rolesFor("mechanics.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_no, first_name, last_name, field_position, phone, email, hire_date, daily_rate, is_active, profile:profiles!profiles_employee_id_fkey(username)")
    .eq("id", id)
    .eq("employee_type", "field")
    .is("deleted_at", null)
    .maybeSingle()
  if (error) throw new Error(`Could not load the mechanic: ${error.message}`)
  if (!data) return null

  return {
    id: data.id,
    employeeNo: data.employee_no,
    firstName: data.first_name,
    lastName: data.last_name,
    position: data.field_position as FieldPosition,
    phone: data.phone ?? "",
    email: data.email ?? "",
    hireDate: data.hire_date ?? "",
    dailyRate: data.daily_rate === null ? "" : String(data.daily_rate),
    isActive: data.is_active,
    username: (Array.isArray(data.profile) ? data.profile[0] : data.profile)?.username ?? null,
  }
}
