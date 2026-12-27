"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { createBrandSchema, updateBrandSchema } from "./vehicle-brands.schema"

/** What the user typed, to refill the form after an error. */
function typedValues(formData: FormData): Record<string, string> {
  return { name: String(formData.get("name") ?? ""), isActive: formData.get("isActive") === "on" ? "on" : "" }
}

type DbError = { code?: string; message: string }

function dbProblem(error: DbError, values: Record<string, string>): ActionResult<never> {
  if (error.code === "23505") {
    return { ok: false, error: "Check the fields below.", fieldErrors: { name: ["This brand is already in the list."] }, values }
  }
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this.", values }
  console.error(`Brand save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: "The brand could not be saved. Try again.", values }
}

function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(error).fieldErrors, values }
}

export async function createBrand(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const values = typedValues(formData)

  const parsed = createBrandSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)

  const supabase = await createClient()
  const { data, error } = await supabase.from("vehicle_brands").insert({ name: parsed.data.name }).select("id").single()
  if (error) return dbProblem(error, values)

  revalidatePath("/vehicles/brands")
  return { ok: true, data: { message: `${parsed.data.name} was added.`, next: `/vehicles/brands/${data.id}` } }
}

export async function updateBrand(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const values = typedValues(formData)

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Brand not found.", values }

  const parsed = updateBrandSchema.safeParse({ name: values.name, isActive: values.isActive === "on" })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("vehicle_brands")
    .update({ name: input.name, is_active: input.isActive })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, values)
  if (!data?.length) return { ok: false, error: "Brand not found.", values }

  revalidatePath("/vehicles/brands")
  revalidatePath(`/vehicles/brands/${id.data}`)
  return { ok: true, data: { message: `${input.name} was updated.`, next: `/vehicles/brands/${id.data}` } }
}

/** Soft delete of a brand that no vehicle has; the database refuses one that is in use. Its History stays. */
export async function deleteBrand(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("vehicleBrands.manage"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Brand not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("vehicle_brands")
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error?.code === "23503") return { ok: false, error: "A vehicle now has this brand, so it cannot be deleted. Switch it off instead." }
  if (error) return dbProblem(error, {})
  if (!data?.length) return { ok: false, error: "Brand not found." }

  revalidatePath("/vehicles/brands")
  return { ok: true, data: { message: "The brand was deleted.", next: "/vehicles/brands" } }
}
