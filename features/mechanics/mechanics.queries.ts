import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { LIST_MAX_ROWS } from "@/lib/search-params"
import type { FieldPosition } from "./mechanics.schema"

// The shop has tens of mechanics and helpers, not thousands: read them all; the list's table searches, sorts and pages them.
const MAX_ROWS = LIST_MAX_ROWS

export type MechanicRow = {
  id: string
  employeeNo: string
  fullName: string
  position: FieldPosition
  phone: string | null
  hireDate: string | null
  /** When the record was added (a database timestamp). */
  createdAt: string
  isActive: boolean
  /** Only filled for roles that manage mechanics; null for everyone else (never sent to their browser). */
  dailyRate: number | null
}

/** Mechanics and helpers (field employees). Everyone signed in may read; pay is for Admin and Service Admin only. */
export async function listMechanics() {
  const user = await requireRole(rolesFor("mechanics.view"))
  const canManage = can(user.role, "mechanics.manage")
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_no, first_name, last_name, field_position, phone, hire_date, is_active, created_at")
    .eq("employee_type", "field")
    .is("deleted_at", null)
    .order("employee_no")
    .limit(MAX_ROWS)
  if (error) throw new Error(`Could not load mechanics: ${error.message}`)

  // Pay is read separately, and only for the roles that may see it: the column itself cannot be selected by any login.
  const rates = new Map<string, number>()
  if (canManage) {
    const { data: pay, error: payError } = await supabase.rpc("field_daily_rates")
    if (payError) throw new Error(`Could not load mechanics: ${payError.message}`)
    for (const row of pay) rates.set(row.employee_id, row.daily_rate)
  }

  const rows: MechanicRow[] = data.map((e) => ({
    id: e.id,
    employeeNo: e.employee_no,
    fullName: `${e.first_name} ${e.last_name}`.trim(),
    // The database guarantees a position for every field employee.
    position: e.field_position as FieldPosition,
    phone: e.phone,
    hireDate: e.hire_date,
    createdAt: e.created_at,
    isActive: e.is_active,
    dailyRate: rates.get(e.id) ?? null,
  }))

  return { rows, canManage }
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
  /** When the record was added (a database timestamp). */
  createdAt: string
  dailyRate: string
  isActive: boolean
  /** The login name, when the mechanic has one. Only Admin can read it. */
  username: string | null
}

/** One mechanic for the details page and the edit form. Null when it does not exist. The daily rate is read only for those who manage mechanics. */
export async function getMechanic(id: string): Promise<MechanicDetails | null> {
  const user = await requireRole(rolesFor("mechanics.view"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_no, first_name, last_name, field_position, phone, email, hire_date, is_active, created_at, profile:profiles!profiles_employee_id_fkey(username)")
    .eq("id", id)
    .eq("employee_type", "field")
    .is("deleted_at", null)
    .maybeSingle()
  if (error) throw new Error(`Could not load the mechanic: ${error.message}`)
  if (!data) return null

  const { data: pay, error: payError } = can(user.role, "mechanics.manage")
    ? await supabase.rpc("field_daily_rates", { p_employee_id: id })
    : { data: [], error: null }
  if (payError) throw new Error(`Could not load the mechanic: ${payError.message}`)

  return {
    id: data.id,
    employeeNo: data.employee_no,
    firstName: data.first_name,
    lastName: data.last_name,
    position: data.field_position as FieldPosition,
    phone: data.phone ?? "",
    email: data.email ?? "",
    hireDate: data.hire_date ?? "",
    createdAt: data.created_at,
    dailyRate: pay.length ? String(pay[0].daily_rate) : "",
    isActive: data.is_active,
    username: (Array.isArray(data.profile) ? data.profile[0] : data.profile)?.username ?? null,
  }
}
