import "server-only"
import { requireRole } from "@/lib/dal/user"
import { rolesFor, type AppRole } from "@/lib/dal/permissions"
import { createClient } from "@/lib/supabase/server"
import { countBy, LIST_MAX_ROWS, LIST_PAGE_SIZE } from "@/lib/search-params"

const MAX_ROWS = LIST_MAX_ROWS // tens of logins: read once, then filter and cut to the requested size

export type UserRow = {
  id: string
  username: string
  role: AppRole
  isActive: boolean
  mustChangePassword: boolean
  employeeNo: string
  fullName: string
  email: string | null
  jobTitle: string | null
}

export type UserFilters = { q?: string; role?: AppRole; status?: "active" | "inactive"; limit?: number }

type EmployeeEmbed = { employee_no: string; first_name: string; last_name: string; email: string | null; job_title: string | null }

/** Every login with its employee, for Admin's Users & roles page. */
export async function listUsers(filters: UserFilters) {
  await requireRole(rolesFor("users.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, username, role, is_active, must_change_password, employee:employees!profiles_employee_id_fkey(employee_no, first_name, last_name, email, job_title)"
    )
    .is("deleted_at", null)
    .order("username")
    .limit(MAX_ROWS)
  if (error) throw new Error(`Could not load users: ${error.message}`)

  let rows: UserRow[] = data.map((p) => {
    const e = (Array.isArray(p.employee) ? p.employee[0] : p.employee) as EmployeeEmbed | null
    return {
      id: p.id,
      username: p.username,
      role: p.role,
      isActive: p.is_active,
      mustChangePassword: p.must_change_password,
      employeeNo: e?.employee_no ?? "",
      fullName: e ? `${e.first_name} ${e.last_name}`.trim() : "",
      email: e?.email ?? null,
      jobTitle: e?.job_title ?? null,
    }
  })

  const q = filters.q?.trim().toLowerCase()
  if (q) {
    rows = rows.filter((r) => [r.username, r.fullName, r.employeeNo, r.email].some((v) => v?.toLowerCase().includes(q)))
  }
  if (filters.role) rows = rows.filter((r) => r.role === filters.role)
  // The status cards count the rows that match everything except the status filter (see StatusCards).
  const counts = countBy(rows.map((r) => (r.isActive ? "active" : "inactive")))
  if (filters.status === "active") rows = rows.filter((r) => r.isActive)
  if (filters.status === "inactive") rows = rows.filter((r) => !r.isActive)

  const total = rows.length
  return { counts, rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE), total }
}
