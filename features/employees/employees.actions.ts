"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { generateTemporaryPassword } from "@/lib/auth/temporary-password"
import { rolesFor, type AppRole } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { createAuthLogin, deleteAuthLogin, setAuthBanned } from "@/features/users/user-admin"
import {
  addLoginSchema,
  registerEmployeeSchema,
  updateEmployeeSchema,
  type AddedLogin,
  type RegisteredEmployee,
} from "./employees.schema"

const TEXT_FIELDS = ["firstName", "lastName", "jobTitle", "phone", "email", "hireDate", "dailyRate", "accountType", "username", "role"] as const

/** What the user typed, to refill the form after an error. Never includes passwords. */
function typedValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {}
  for (const key of TEXT_FIELDS) values[key] = String(formData.get(key) ?? "")
  values.createLogin = formData.get("createLogin") === "on" ? "on" : ""
  values.isActive = formData.get("isActive") === "on" ? "on" : ""
  return values
}

type DbError = { code?: string; message: string }

/** Turns a database error into something a person can act on. */
function dbProblem(error: DbError, values: Record<string, string>): ActionResult<never> {
  if (error.code === "23505" && error.message.includes("employees_email_key")) {
    return { ok: false, error: "Check the fields below.", fieldErrors: { email: ["Another employee already uses this email."] }, values }
  }
  if (error.code === "23505" && error.message.includes("profiles_username")) {
    return { ok: false, error: "Check the fields below.", fieldErrors: { username: ["That username is already taken."] }, values }
  }
  if (error.code === "42501") {
    return { ok: false, error: "You are not allowed to do this.", values }
  }
  if (error.code === "23514" && error.message.includes("pending tasks")) {
    return { ok: false, error: "Check the fields below.", fieldErrors: { accountType: ["This employee has pending tasks. Complete, cancel or reassign them first."] }, values }
  }
  console.error(`Employee save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: "The employee could not be saved. Try again.", values }
}

export async function registerEmployee(
  _prev: ActionResult<RegisteredEmployee> | null,
  formData: FormData
): Promise<ActionResult<RegisteredEmployee>> {
  await requireRole(rolesFor("employees.office.manage"))
  const values = typedValues(formData)

  const parsed = registerEmployeeSchema.safeParse({
    firstName: values.firstName,
    lastName: values.lastName,
    jobTitle: values.jobTitle,
    phone: values.phone,
    email: values.email,
    hireDate: values.hireDate,
    dailyRate: values.dailyRate,
    accountType: values.accountType,
    createLogin: values.createLogin === "on",
    username: values.username,
    role: values.role,
  })
  if (!parsed.success) {
    return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(parsed.error).fieldErrors, values }
  }
  const input = parsed.data

  // 1. The Auth login first (the profile row points at it). A temporary password is
  //    generated here and shown to the Admin once; the user must change it at first sign-in.
  let userId: string | null = null
  let temporaryPassword: string | null = null
  if (input.createLogin) {
    temporaryPassword = generateTemporaryPassword()
    const created = await createAuthLogin(input.username, temporaryPassword)
    if (!created.ok) {
      return created.taken
        ? { ok: false, error: "Check the fields below.", fieldErrors: { username: ["That username is already taken."] }, values }
        : { ok: false, error: "The login could not be created. Try again.", values }
    }
    userId = created.userId
  }

  // 2. Employee + profile in one database transaction, as the signed-in Admin (RLS applies).
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("register_office_employee", {
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_job_title: input.jobTitle ?? undefined,
    p_phone: input.phone ?? undefined,
    p_email: input.email ?? undefined,
    p_hire_date: input.hireDate ?? undefined,
    p_daily_rate: input.dailyRate ?? undefined,
    p_user_id: userId ?? undefined,
    p_username: input.createLogin ? input.username : undefined,
    p_role: input.createLogin ? (input.role as AppRole) : undefined,
    p_must_change_password: true,
  })
  const row = data?.[0]
  if (error || !row) {
    // Nothing was saved in the database; do not leave a login behind.
    if (userId) await deleteAuthLogin(userId)
    return error ? dbProblem(error, values) : { ok: false, error: "The employee could not be saved. Try again.", values }
  }

  // The registration function makes every employee a user; a system account is set right after.
  if (input.accountType === "system") {
    const marked = await supabase.from("employees").update({ account_type: "system" }).eq("id", row.out_employee_id).select("id")
    if (marked.error || !marked.data?.length) {
      console.error(`Employee account type save failed: ${marked.error?.code ?? "unknown"}.`)
      revalidatePath("/admin/employees")
      return { ok: false, error: `${row.out_employee_no} was registered, but could not be marked as a system account. Open it under Employees and set the type there.`, values }
    }
  }

  revalidatePath("/admin/employees")
  revalidatePath("/admin/users")
  return {
    ok: true,
    data: {
      employeeId: row.out_employee_id,
      employeeNo: row.out_employee_no,
      fullName: `${input.firstName} ${input.lastName}`,
      username: input.createLogin ? input.username : null,
      temporaryPassword,
    },
  }
}

export async function updateEmployee(
  _prev: ActionResult<Saved> | null,
  formData: FormData
): Promise<ActionResult<Saved>> {
  const admin = await requireRole(rolesFor("employees.office.manage"))
  const values = typedValues(formData)

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Employee not found.", values }

  const parsed = updateEmployeeSchema.safeParse({
    firstName: values.firstName,
    lastName: values.lastName,
    jobTitle: values.jobTitle,
    phone: values.phone,
    email: values.email,
    hireDate: values.hireDate,
    dailyRate: values.dailyRate,
    accountType: values.accountType,
    isActive: values.isActive === "on",
  })
  if (!parsed.success) {
    return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(parsed.error).fieldErrors, values }
  }
  const input = parsed.data
  if (!input.isActive && id.data === admin.employeeId) {
    return { ok: false, error: "You cannot deactivate your own employee record.", values }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("employees")
    .update({
      first_name: input.firstName,
      last_name: input.lastName,
      job_title: input.jobTitle,
      phone: input.phone,
      email: input.email,
      hire_date: input.hireDate,
      daily_rate: input.dailyRate,
      account_type: input.accountType,
      is_active: input.isActive,
    })
    .eq("id", id.data)
    .eq("employee_type", "office")
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, values)
  if (!data?.length) return { ok: false, error: "Employee not found.", values }

  // Someone who is no longer active cannot keep a working login.
  if (!input.isActive) {
    const { data: disabled } = await supabase
      .from("profiles")
      .update({ is_active: false })
      .eq("employee_id", id.data)
      .eq("is_active", true)
      .select("id")
    for (const profile of disabled ?? []) await setAuthBanned(profile.id, true)
  }

  revalidatePath("/admin/employees")
  revalidatePath("/admin/users")
  return { ok: true, data: { message: `${input.firstName} ${input.lastName} was updated.`, next: "/admin/employees" } }
}

/** Gives a registered office employee a login. Admin only; the temporary password is shown once. */
export async function addEmployeeLogin(
  _prev: ActionResult<AddedLogin> | null,
  formData: FormData
): Promise<ActionResult<AddedLogin>> {
  await requireRole(rolesFor("employees.office.manage"))
  const values = { username: String(formData.get("username") ?? ""), role: String(formData.get("role") ?? "") }

  const parsed = addLoginSchema.safeParse({ employeeId: formData.get("employeeId"), ...values })
  if (!parsed.success) {
    return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(parsed.error).fieldErrors, values }
  }
  const input = parsed.data

  // The employee must exist, be an active office employee and have no login yet (RLS applies: Admin only).
  const supabase = await createClient()
  const { data: employee, error: findError } = await supabase
    .from("employees")
    .select("id, is_active, profile:profiles!profiles_employee_id_fkey(id)")
    .eq("id", input.employeeId)
    .eq("employee_type", "office")
    .is("deleted_at", null)
    .maybeSingle()
  if (findError || !employee) return { ok: false, error: "Employee not found.", values }
  if (!employee.is_active) return { ok: false, error: "Switch the employee on before giving them a login.", values }
  const existing = Array.isArray(employee.profile) ? employee.profile[0] : employee.profile
  if (existing) return { ok: false, error: "This employee already has a login. Manage it under Users & roles.", values }

  const temporaryPassword = generateTemporaryPassword()
  const created = await createAuthLogin(input.username, temporaryPassword)
  if (!created.ok) {
    return created.taken
      ? { ok: false, error: "Check the fields below.", fieldErrors: { username: ["That username is already taken."] }, values }
      : { ok: false, error: "The login could not be created. Try again.", values }
  }

  const { error } = await supabase.from("profiles").insert({
    id: created.userId,
    employee_id: input.employeeId,
    username: input.username,
    role: input.role,
    must_change_password: true,
  })
  if (error) {
    // Nothing was saved in the database; do not leave a login behind.
    await deleteAuthLogin(created.userId)
    return dbProblem(error, values)
  }

  revalidatePath("/admin/employees")
  revalidatePath("/admin/users")
  revalidatePath("/admin/login-requests")
  return { ok: true, data: { username: input.username, temporaryPassword } }
}
