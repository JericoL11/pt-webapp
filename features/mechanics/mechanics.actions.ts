"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { setAuthBanned } from "@/features/users/user-admin"
import { createMechanicSchema, updateMechanicSchema } from "./mechanics.schema"

const TEXT_FIELDS = ["firstName", "lastName", "position", "phone", "email", "dailyRate"] as const

/** What the user typed, to refill the form after an error. */
function typedValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {}
  for (const key of TEXT_FIELDS) values[key] = String(formData.get(key) ?? "")
  values.isActive = formData.get("isActive") === "on" ? "on" : ""
  return values
}

type DbError = { code?: string; message: string }

function dbProblem(error: DbError, values: Record<string, string>): ActionResult<never> {
  if (error.code === "23505" && error.message.includes("employees_email_key")) {
    return { ok: false, error: "Check the fields below.", fieldErrors: { email: ["Another employee already uses this email."] }, values }
  }
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this.", values }
  console.error(`Mechanic save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: "The mechanic could not be saved. Try again.", values }
}

/** Someone who is switched off or deleted cannot keep a working login. */
async function switchOffLogin(supabase: Awaited<ReturnType<typeof createClient>>, employeeId: string) {
  const { data: disabled } = await supabase
    .from("profiles")
    .update({ is_active: false })
    .eq("employee_id", employeeId)
    .eq("is_active", true)
    .select("id")
  for (const profile of disabled ?? []) await setAuthBanned(profile.id, true)
}

function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(error).fieldErrors, values }
}

export async function createMechanic(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("mechanics.manage"))
  const values = typedValues(formData)

  const parsed = createMechanicSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase.from("employees").insert({
    employee_type: "field",
    employee_no: "", // the database fills in the next MEC- number
    first_name: input.firstName,
    last_name: input.lastName,
    field_position: input.position,
    phone: input.phone,
    email: input.email,
    daily_rate: input.dailyRate,
  }).select("id").single()
  if (error) return dbProblem(error, values)

  revalidatePath("/mechanics")
  return { ok: true, data: { message: `${input.firstName} ${input.lastName} was added.`, next: `/mechanics/${data.id}` } }
}

export async function updateMechanic(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("mechanics.manage"))
  const values = typedValues(formData)

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Mechanic not found.", values }

  const parsed = updateMechanicSchema.safeParse({ ...values, isActive: values.isActive === "on" })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("employees")
    .update({
      first_name: input.firstName,
      last_name: input.lastName,
      field_position: input.position,
      phone: input.phone,
      email: input.email,
      daily_rate: input.dailyRate,
      is_active: input.isActive,
    })
    .eq("id", id.data)
    .eq("employee_type", "field")
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, values)
  if (!data?.length) return { ok: false, error: "Mechanic not found.", values }
  if (!input.isActive) await switchOffLogin(supabase, id.data)

  revalidatePath("/mechanics")
  revalidatePath(`/mechanics/${id.data}`)
  revalidatePath("/admin/users")
  return { ok: true, data: { message: `${input.firstName} ${input.lastName} was updated.`, next: `/mechanics/${id.data}` } }
}

/** Soft delete: the record stays (repair orders and the history still point at it) but disappears from the lists. */
export async function deleteMechanic(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("mechanics.manage"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Mechanic not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("employees")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", id.data)
    .eq("employee_type", "field")
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, {})
  if (!data?.length) return { ok: false, error: "Mechanic not found." }
  await switchOffLogin(supabase, id.data)

  revalidatePath("/mechanics")
  revalidatePath("/admin/users")
  return { ok: true, data: { message: "The mechanic was deleted.", next: "/mechanics" } }
}
