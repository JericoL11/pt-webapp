import "server-only"
import { requireRole } from "@/lib/dal/user"
import { rolesFor, type AppRole } from "@/lib/dal/permissions"
import { createClient } from "@/lib/supabase/server"
import { countBy, LIST_MAX_ROWS, LIST_PAGE_SIZE } from "@/lib/search-params"
import { POSITION_LABELS, type FieldPosition } from "@/features/mechanics/mechanics.schema"
import { freeUsername } from "./employee-login"

// The shop has tens of employees, not hundreds: read once, then filter and cut to the requested size.
const MAX_ROWS = LIST_MAX_ROWS

export type EmployeeRow = {
  id: string
  employeeNo: string
  fullName: string
  /** Office people sign in; field people (mechanics and helpers) never do. */
  type: "office" | "field"
  /** Job title for office staff, position for mechanics and helpers. */
  jobTitle: string | null
  phone: string | null
  email: string | null
  isActive: boolean
  accountType: "user" | "system"
  login: { username: string; role: AppRole; isActive: boolean; mustChangePassword: boolean } | null
}

export type EmployeeFilters = { q?: string; status?: "active" | "inactive"; type?: "office" | "field"; limit?: number }

type ProfileEmbed = { username: string; role: AppRole; is_active: boolean; must_change_password: boolean }

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

/** Every employee: office staff with their login if they have one, and the field staff (mechanics and helpers). */
export async function listEmployees(filters: EmployeeFilters) {
  await requireRole(rolesFor("employees.office.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select(
      "id, employee_no, employee_type, field_position, first_name, last_name, job_title, phone, email, is_active, account_type, profile:profiles!profiles_employee_id_fkey(username, role, is_active, must_change_password)"
    )
    .is("deleted_at", null)
    .order("employee_type", { ascending: false })
    .order("employee_no")
    .limit(MAX_ROWS)
  if (error) throw new Error(`Could not load employees: ${error.message}`)

  let rows: EmployeeRow[] = data.map((e) => {
    const profile = one(e.profile as ProfileEmbed | ProfileEmbed[] | null)
    return {
      id: e.id,
      employeeNo: e.employee_no,
      fullName: `${e.first_name} ${e.last_name}`.trim(),
      type: e.employee_type,
      jobTitle: e.employee_type === "field" && e.field_position ? POSITION_LABELS[e.field_position as FieldPosition] : e.job_title,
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
  if (filters.type) rows = rows.filter((r) => r.type === filters.type)
  // The status cards count the rows that match everything except the status filter (see StatusCards).
  const counts = countBy(rows.map((r) => (r.isActive ? "active" : "inactive")))
  if (filters.status === "active") rows = rows.filter((r) => r.isActive)
  if (filters.status === "inactive") rows = rows.filter((r) => !r.isActive)

  const total = rows.length
  return { counts, rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE), total }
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
      "id, employee_no, employee_type, field_position, first_name, last_name, job_title, phone, email, hire_date, daily_rate, is_active, account_type, profile:profiles!profiles_employee_id_fkey(username)"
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

export type LoginRequestRow = {
  id: string
  employeeNo: string
  fullName: string
  type: "office" | "field"
  /** Job title for office staff, position for mechanics and helpers. */
  jobTitle: string | null
  email: string | null
  accountType: "user" | "system"
}

/** Active employees, office and field, who have no login yet (the Admin's to-do list). */
export async function listEmployeesWithoutLogin(filters: { q?: string; type?: "office" | "field"; limit?: number }) {
  await requireRole(rolesFor("employees.office.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_no, employee_type, field_position, first_name, last_name, job_title, email, account_type, profile:profiles!profiles_employee_id_fkey(id)")
    .eq("is_active", true)
    .is("deleted_at", null)
    .order("employee_type", { ascending: false })
    .order("employee_no")
    .limit(MAX_ROWS)
  if (error) throw new Error(`Could not load employees: ${error.message}`)

  let rows: LoginRequestRow[] = data
    .filter((e) => !one(e.profile as { id: string } | { id: string }[] | null))
    .map((e) => ({
      id: e.id,
      employeeNo: e.employee_no,
      fullName: `${e.first_name} ${e.last_name}`.trim(),
      type: e.employee_type,
      jobTitle: e.employee_type === "field" && e.field_position ? POSITION_LABELS[e.field_position as FieldPosition] : e.job_title,
      email: e.email,
      accountType: e.account_type,
    }))

  const q = filters.q?.trim().toLowerCase()
  if (q) rows = rows.filter((r) => [r.employeeNo, r.fullName, r.jobTitle, r.email].some((v) => v?.toLowerCase().includes(q)))
  // The type cards count the rows that match the search, before the type filter (see StatusCards).
  const counts = countBy(rows.map((r) => r.type))
  if (filters.type) rows = rows.filter((r) => r.type === filters.type)

  const total = rows.length
  return { counts, rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE), total }
}

/** The few facts the Add login window needs about any employee, office or field. Null when it does not exist. */
export async function getEmployeeForLogin(id: string) {
  await requireRole(rolesFor("employees.office.manage"))
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_no, employee_type, first_name, last_name, email")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle()
  if (error) throw new Error(`Could not load the employee: ${error.message}`)
  return data
    ? {
        id: data.id, employeeNo: data.employee_no, type: data.employee_type, fullName: `${data.first_name} ${data.last_name}`.trim(),
        email: data.email ?? "", suggestedUsername: await freeUsername(supabase, data.first_name, data.employee_no),
      }
    : null
}

/** The username to prefill in the Add login form for an existing employee (first name + employee number, free). Admin only. */
export async function suggestedUsernameFor(firstName: string, employeeNo: string) {
  await requireRole(rolesFor("employees.office.manage"))
  return freeUsername(await createClient(), firstName, employeeNo)
}

/** The number the next office employee will most likely get (the highest EMP number so far plus one), for the username suggestion on the registration form. */
export async function nextOfficeNumber() {
  await requireRole(rolesFor("employees.office.manage"))
  const { data } = await (await createClient())
    .from("employees")
    .select("employee_no")
    .eq("employee_type", "office")
    .order("employee_no", { ascending: false })
    .limit(1)
  const last = Number((data?.[0]?.employee_no ?? "").replace(/\D/g, ""))
  return (Number.isFinite(last) ? last : 0) + 1
}
