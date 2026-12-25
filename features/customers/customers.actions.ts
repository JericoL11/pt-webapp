"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import type { Database } from "@/lib/supabase/database.types"
import { createClient } from "@/lib/supabase/server"
import { customerSchema, vehicleLabel, vehicleSchema } from "./customers.schema"

const CUSTOMER_FIELDS = ["name", "contactPerson", "phone", "email", "address"] as const
const VEHICLE_FIELDS = ["unitType", "brandId", "makeModel", "plateNo", "chassisNo", "serialNo", "warrantyUntil", "notes"] as const

/** What the user typed, to refill the form after an error. */
function typed(formData: FormData, keys: readonly string[]): Record<string, string> {
  const values: Record<string, string> = {}
  for (const key of keys) values[key] = String(formData.get(key) ?? "")
  return values
}

type DbError = { code?: string; message: string }

function dbProblem(error: DbError, what: string, values: Record<string, string>): ActionResult<never> {
  if (error.code === "23514" && error.message.includes("brand is switched off")) {
    return { ok: false, error: "Check the fields below.", fieldErrors: { brandId: ["This brand is switched off. Choose another."] }, values }
  }
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this.", values }
  console.error(`${what} save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: `The ${what} could not be saved. Try again.`, values }
}

function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(error).fieldErrors, values }
}

type CustomerInsert = Database["public"]["Tables"]["customers"]["Insert"]

export async function createCustomer(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  const user = await requireRole(rolesFor("customers.edit"))
  const values = { ...typed(formData, CUSTOMER_FIELDS), isVip: formData.get("isVip") === "on" ? "on" : "" }

  const parsed = customerSchema.safeParse({ ...values, isVip: values.isVip === "on" })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const row: CustomerInsert = {
    name: input.name,
    contact_person: input.contactPerson,
    phone: input.phone,
    email: input.email,
    address: input.address,
  }
  // Only Admin and Service Admin set VIP; everyone else never sends it (the database refuses it anyway).
  if (can(user.role, "customers.vip")) row.is_vip = input.isVip

  const supabase = await createClient()
  const { data, error } = await supabase.from("customers").insert(row).select("id").single()
  if (error) return dbProblem(error, "customer", values)

  revalidatePath("/customers")
  return { ok: true, data: { message: `${input.name} was added.`, next: `/customers/${data.id}` } }
}

export async function updateCustomer(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  const user = await requireRole(rolesFor("customers.edit"))
  const values = { ...typed(formData, CUSTOMER_FIELDS), isVip: formData.get("isVip") === "on" ? "on" : "" }

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Customer not found.", values }

  const parsed = customerSchema.safeParse({ ...values, isVip: values.isVip === "on" })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const row: Database["public"]["Tables"]["customers"]["Update"] = {
    name: input.name,
    contact_person: input.contactPerson,
    phone: input.phone,
    email: input.email,
    address: input.address,
  }
  if (can(user.role, "customers.vip")) row.is_vip = input.isVip

  const supabase = await createClient()
  const { data, error } = await supabase.from("customers").update(row).eq("id", id.data).is("deleted_at", null).select("id")
  if (error) return dbProblem(error, "customer", values)
  if (!data?.length) return { ok: false, error: "Customer not found.", values }

  revalidatePath("/customers")
  revalidatePath(`/customers/${id.data}`)
  return { ok: true, data: { message: `${input.name} was updated.`, next: `/customers/${id.data}` } }
}

/** The quick VIP switch on the details page. Admin and Service Admin only (checked here, and by a database trigger). */
export async function setCustomerVip(rawId: string, isVip: boolean): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("customers.vip"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Customer not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("customers")
    .update({ is_vip: isVip })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("name")
  if (error) return dbProblem(error, "customer", {})
  if (!data?.length) return { ok: false, error: "Customer not found." }

  revalidatePath("/customers")
  revalidatePath(`/customers/${id.data}`)
  const name = data[0].name
  return { ok: true, data: { message: isVip ? `${name} is now a VIP customer.` : `${name} is no longer a VIP customer.` } }
}

/** Soft delete: the customer disappears from the lists; its vehicles, repair orders and history stay in the records. */
export async function deleteCustomer(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("customers.delete"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Customer not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("customers")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, "customer", {})
  if (!data?.length) return { ok: false, error: "Customer not found." }

  revalidatePath("/customers")
  return { ok: true, data: { message: "The customer was deleted.", next: "/customers" } }
}

// ---------------------------------------------------------------------------------------------
// Vehicles (the customer's fleet). Everyone signed in may add and edit; only back office deletes.
// ---------------------------------------------------------------------------------------------

type VehicleFormValues = Record<string, string>

function vehicleInput(formData: FormData, customerId: string): { values: VehicleFormValues; raw: Record<string, string> } {
  const values = typed(formData, VEHICLE_FIELDS)
  return { values, raw: { ...values, customerId } }
}

export async function createVehicle(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("customers.edit"))

  const customerId = z.uuid().safeParse(formData.get("customerId"))
  const { values, raw } = vehicleInput(formData, String(formData.get("customerId") ?? ""))
  if (!customerId.success) return { ok: false, error: "Customer not found.", values }

  const parsed = vehicleSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.from("vehicles").insert({
    customer_id: input.customerId,
    unit_type: input.unitType,
    brand_id: input.brandId,
    make_model: input.makeModel,
    plate_no: input.plateNo,
    chassis_no: input.chassisNo,
    serial_no: input.serialNo,
    warranty_until: input.warrantyUntil,
    notes: input.notes,
  })
  if (error) return dbProblem(error, "vehicle", values)

  revalidatePath("/customers")
  revalidatePath(`/customers/${input.customerId}`)
  return { ok: true, data: { message: `${vehicleLabel(input)} was added.`, next: `/customers/${input.customerId}` } }
}

export async function updateVehicle(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("customers.edit"))

  const id = z.uuid().safeParse(formData.get("id"))
  const { values, raw } = vehicleInput(formData, String(formData.get("customerId") ?? ""))
  if (!id.success) return { ok: false, error: "Vehicle not found.", values }

  const parsed = vehicleSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("vehicles")
    .update({
      unit_type: input.unitType,
      brand_id: input.brandId,
      make_model: input.makeModel,
      plate_no: input.plateNo,
      chassis_no: input.chassisNo,
      serial_no: input.serialNo,
      warranty_until: input.warrantyUntil,
      notes: input.notes,
    })
    .eq("id", id.data)
    .eq("customer_id", input.customerId)
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, "vehicle", values)
  if (!data?.length) return { ok: false, error: "Vehicle not found.", values }

  revalidatePath("/customers")
  revalidatePath(`/customers/${input.customerId}`)
  return { ok: true, data: { message: `${vehicleLabel(input)} was updated.`, next: `/customers/${input.customerId}` } }
}

/** Soft delete: the vehicle leaves the customer's list; past repair orders and the history keep it. */
export async function deleteVehicle(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("customers.delete"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Vehicle not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("vehicles")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("customer_id")
  if (error) return dbProblem(error, "vehicle", {})
  if (!data?.length) return { ok: false, error: "Vehicle not found." }

  revalidatePath("/customers")
  revalidatePath(`/customers/${data[0].customer_id}`)
  return { ok: true, data: { message: "The vehicle was deleted." } }
}
