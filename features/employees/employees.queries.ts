import "server-only"
import { requireRole } from "@/lib/dal/user"
import { rolesFor, type AppRole } from "@/lib/dal/permissions"
import { createClient } from "@/lib/supabase/server"
import { LIST_MAX_ROWS, LIST_PAGE_SIZE } from "@/lib/search-params"

// The shop has tens of office employees, not thousands: read once, then filter and cut to the requested size.
const MAX_ROWS = LIST_MAX_ROWS

export type EmployeeRow = {
  id: string
  employeeNo: string
  fullName: string
  jobTitle: string | null
  phone: string | null
  email: string | null
  isActive: boolean
  accountType: "user" | "system"
  login: { username: string; role: AppRole; isActive: boolean; mustChangePassword: boolean } | null
}

export type EmployeeFilters = { q?: string; status?: "active" | "inactive"; limit?: number }

type ProfileEmbed = { username: string; role: AppRole; is_active: boolean; must_change_password: boolean }

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

/** Office employees (the people who work in the office), with their login if they have one. */
export async function listOfficeEmployees(filters: EmployeeFilters) {
  await requireRole(rolesFor("employees.office.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select(
      "id, employee_no, first_name, last_name, job_title, phone, email, is_active, account_type, profile:profiles!profiles_employee_id_fkey(username, role, is_active, must_change_password)"
    )
    .eq("employee_type", "office")
    .is("deleted_at", null)
    .order("employee_no")
    .limit(MAX_ROWS)
  if (error) throw new Error(`Could not load employees: ${error.message}`)

  let rows: EmployeeRow[] = data.map((e) => {
    const profile = one(e.profile as ProfileEmbed | ProfileEmbed[] | null)
    return {
      id: e.id,
      employeeNo: e.employee_no,
      fullName: `${e.first_name} ${e.last_name}`.trim(),
      jobTitle: e.job_title,
      phone: e.phone,
      email: e.email,
      isActive: e.is_active,
      accountType: e.account_type,
      login: profile
        ? { username: profile.username, role: profile.role, isActive: profile.is_active, mustChangePassword: profile.must_change_password }
        : null,
    }
  })

  const q = filters.q?.trim().toLowerCase()
  if (q) {
    rows = rows.filter((r) =>
      [r.employeeNo, r.fullName, r.jobTitle, r.email, r.phone, r.login?.username].some((v) => v?.toLowerCase().includes(q))
    )
  }
  if (filters.status === "active") rows = rows.filter((r) => r.isActive)
  if (filters.status === "inactive") rows = rows.filter((r) => !r.isActive)

  const total = rows.length
  return { rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE), total }
}

export type EmployeeDetails = {
  id: string
  employeeNo: string
  firstName: string
  lastName: string
  jobTitle: string
  phone: string
  email: string
  hireDate: string
  dailyRate: string
  accountType: "user" | "system"
  isActive: boolean
  username: string | null
}

/** One office employee for the edit form. Null when it does not exist. */
export async function getOfficeEmployee(id: string): Promise<EmployeeDetails | null> {
  await requireRole(rolesFor("employees.office.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select(
      "id, employee_no, first_name, last_name, job_title, phone, email, hire_date, daily_rate, is_active, account_type, profile:profiles!profiles_employee_id_fkey(username)"
    )
    .eq("id", id)
    .eq("employee_type", "office")
    .is("deleted_at", null)
    .maybeSingle()
  if (error) throw new Error(`Could not load the employee: ${error.message}`)
  if (!data) return null

  const profile = one(data.profile as { username: string } | { username: string }[] | null)
  return {
    id: data.id,
    employeeNo: data.employee_no,
    firstName: data.first_name,
    lastName: data.last_name,
    jobTitle: data.job_title ?? "",
    phone: data.phone ?? "",
    email: data.email ?? "",
    hireDate: data.hire_date ?? "",
    dailyRate: data.daily_rate === null ? "" : String(data.daily_rate),
    isActive: data.is_active,
    accountType: data.account_type,
    username: profile?.username ?? null,
  }
}
