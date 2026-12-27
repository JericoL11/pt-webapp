"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { type CustomerInput, customerSchema, vehicleLabel, vehicleSchema } from "./customers.schema"

const CUSTOMER_FIELDS = ["name", "tin", "phone", "email", "address", "contacts"] as const
const VEHICLE_FIELDS = ["typeId", "brandId", "makeModel", "plateNo", "chassisNo", "engineNo", "serialNo", "purchaseDate", "warrantyMonths", "warrantyUntil", "notes"] as const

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
  if (error.code === "23514" && error.message.includes("vehicle type is switched off")) {
    return { ok: false, error: "Check the fields below.", fieldErrors: { typeId: ["This type is switched off. Choose another."] }, values }
  }
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this.", values }
  console.error(`${what} save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: `The ${what} could not be saved. Try again.`, values }
}

/** Errors are keyed by the field's name in the form, so a contact's is "contacts.0.name". */
function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {}
  for (const issue of error.issues) (fieldErrors[issue.path.join(".")] ??= []).push(issue.message)
  return { ok: false, error: "Check the fields below.", fieldErrors, values }
}

/** The contacts arrive as one JSON field: the whole list, in the order shown. */
function parseCustomer(values: Record<string, string>) {
  let contacts: unknown
  try {
    contacts = JSON.parse(values.contacts || "[]")
  } catch {
    contacts = null
  }
  return customerSchema.safeParse({ ...values, contacts, isVip: values.isVip === "on" })
}

/** Saves the customer and its contacts together (`save_customer` in the database). */
async function saveCustomer(input: CustomerInput, canSetVip: boolean, id?: string) {
  const supabase = await createClient()
  return supabase.rpc("save_customer", {
    p_name: input.name,
    p_contacts: input.contacts,
    // Left out, a value is saved as empty.
    p_tin: input.tin ?? undefined,
    p_phone: input.phone ?? undefined,
    p_email: input.email ?? undefined,
    p_address: input.address ?? undefined,
    // Only Admin and Service Admin set VIP; everyone else never sends it (the database refuses it anyway).
    p_is_vip: canSetVip ? input.isVip : undefined,
    p_id: id,
  })
}

export async function createCustomer(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  const user = await requireRole(rolesFor("customers.edit"))
  const values = { ...typed(formData, CUSTOMER_FIELDS), isVip: formData.get("isVip") === "on" ? "on" : "" }

  const parsed = parseCustomer(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const { data, error } = await saveCustomer(input, can(user.role, "customers.vip"))
  if (error) return dbProblem(error, "customer", values)

  revalidatePath("/customers")
  return { ok: true, data: { message: `${input.name} was added.`, next: `/customers/${data}` } }
}

export async function updateCustomer(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  const user = await requireRole(rolesFor("customers.edit"))
  const values = { ...typed(formData, CUSTOMER_FIELDS), isVip: formData.get("isVip") === "on" ? "on" : "" }

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Customer not found.", values }

  const parsed = parseCustomer(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const { error } = await saveCustomer(input, can(user.role, "customers.vip"), id.data)
  if (error?.code === "P0002") return { ok: false, error: "The customer or a contact was changed by someone else. Refresh the page.", values }
  if (error) return dbProblem(error, "customer", values)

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
    vehicle_type_id: input.typeId,
    brand_id: input.brandId,
    make_model: input.makeModel,
    plate_no: input.plateNo,
    chassis_no: input.chassisNo,
    serial_no: input.serialNo,
    engine_no: input.engineNo,
    purchase_date: input.purchaseDate,
    warranty_months: input.warrantyMonths,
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
      vehicle_type_id: input.typeId,
      brand_id: input.brandId,
      make_model: input.makeModel,
      plate_no: input.plateNo,
      chassis_no: input.chassisNo,
      serial_no: input.serialNo,
      engine_no: input.engineNo,
      purchase_date: input.purchaseDate,
      warranty_months: input.warrantyMonths,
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
