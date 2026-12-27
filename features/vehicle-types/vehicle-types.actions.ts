"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { createTypeSchema, updateTypeSchema } from "./vehicle-types.schema"

/** What the user typed, to refill the form after an error. */
function typedValues(formData: FormData): Record<string, string> {
  return { name: String(formData.get("name") ?? ""), isActive: formData.get("isActive") === "on" ? "on" : "" }
}

type DbError = { code?: string; message: string }

function dbProblem(error: DbError, values: Record<string, string>): ActionResult<never> {
  if (error.code === "23505") {
    return { ok: false, error: "Check the fields below.", fieldErrors: { name: ["This vehicle type is already in the list."] }, values }
  }
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this.", values }
  console.error(`Vehicle type save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: "The vehicle type could not be saved. Try again.", values }
}

function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(error).fieldErrors, values }
}

export async function createVehicleType(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("vehicleTypes.manage"))
  const values = typedValues(formData)

  const parsed = createTypeSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)

  const supabase = await createClient()
  const { data, error } = await supabase.from("vehicle_types").insert({ name: parsed.data.name }).select("id").single()
  if (error) return dbProblem(error, values)

  revalidatePath("/vehicles/types")
  return { ok: true, data: { message: `${parsed.data.name} was added.`, next: `/vehicles/types/${data.id}` } }
}

export async function updateVehicleType(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("vehicleTypes.manage"))
  const values = typedValues(formData)

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Vehicle type not found.", values }

  const parsed = updateTypeSchema.safeParse({ name: values.name, isActive: values.isActive === "on" })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("vehicle_types")
    .update({ name: input.name, is_active: input.isActive })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, values)
  if (!data?.length) return { ok: false, error: "Vehicle type not found.", values }

  revalidatePath("/vehicles/types")
  revalidatePath(`/vehicles/types/${id.data}`)
  return { ok: true, data: { message: `${input.name} was updated.`, next: `/vehicles/types/${id.data}` } }
}

/** Soft delete of a type that no vehicle has; the database refuses one that is in use. Its History stays. */
export async function deleteVehicleType(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("vehicleTypes.manage"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Vehicle type not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("vehicle_types")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error?.code === "23503") return { ok: false, error: "A vehicle now has this type, so it cannot be deleted. Switch it off instead." }
  if (error) return dbProblem(error, {})
  if (!data?.length) return { ok: false, error: "Vehicle type not found." }

  revalidatePath("/vehicles/types")
  return { ok: true, data: { message: "The vehicle type was deleted.", next: "/vehicles/types" } }
}
