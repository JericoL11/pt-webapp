"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import type { Database } from "@/lib/supabase/database.types"
import { createClient } from "@/lib/supabase/server"
import { cancelReasonSchema, paymentSchema, repairOrderSchema } from "./repair-orders.schema"

const ORDER_FIELDS = [
  "customerId", "vehicleId", "roDate", "docNo", "reportedProblem", "scopeOfRepair",
  "laborCharge", "mobilization", "miscellaneous", "mechanicOvertime", "remarks",
] as const
const PAYMENT_FIELDS = ["paidOn", "amount", "reference", "notes"] as const

/** What the user typed, to refill the form after an error. */
function typed(formData: FormData, keys: readonly string[]): Record<string, string> {
  const values: Record<string, string> = {}
  for (const key of keys) values[key] = String(formData.get(key) ?? "")
  return values
}

type DbError = { code?: string; message: string }

function dbProblem(error: DbError, what: string, values: Record<string, string>): ActionResult<never> {
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this.", values }
  if (error.code === "23503" || error.code === "23514") {
    return { ok: false, error: "Check that the vehicle belongs to the chosen customer.", values }
  }
  console.error(`${what} save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: `The ${what} could not be saved. Try again.`, values }
}

function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(error).fieldErrors, values }
}

function orderValues(formData: FormData) {
  return {
    ...typed(formData, ORDER_FIELDS),
    isWarranty: formData.get("isWarranty") === "on" ? "on" : "",
    // The mechanics are a list of ids; the form re-reads them from this comma-separated string.
    mechanicIds: formData.getAll("mechanicIds").map(String).join(","),
  }
}

function parseOrder(values: Record<string, string>, canSeeCosts: boolean) {
  return repairOrderSchema.safeParse({
    ...values,
    isWarranty: values.isWarranty === "on",
    mechanicOvertime: canSeeCosts ? values.mechanicOvertime : null,
    mechanicIds: values.mechanicIds ? values.mechanicIds.split(",") : [],
  })
}

type OrderInsert = Database["public"]["Tables"]["repair_orders"]["Insert"]

export async function createRepairOrder(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  const user = await requireRole(rolesFor("repairOrders.edit"))
  const canSeeCosts = can(user.role, "repairOrders.costs")
  const values = orderValues(formData)

  const parsed = parseOrder(values, canSeeCosts)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const row: OrderInsert = {
    customer_id: input.customerId,
    vehicle_id: input.vehicleId,
    ro_date: input.roDate,
    doc_no: input.docNo,
    reported_problem: input.reportedProblem,
    scope_of_repair: input.scopeOfRepair,
    is_warranty: input.isWarranty,
    labor_charge: input.laborCharge,
    mobilization: input.mobilization,
    miscellaneous: input.miscellaneous,
    remarks: input.remarks,
  }
  if (canSeeCosts && input.mechanicOvertime !== null) row.mechanic_overtime = input.mechanicOvertime

  // The database numbers the order (RO-0001, RO-0002, …).
  const supabase = await createClient()
  const { data, error } = await supabase.from("repair_orders").insert(row).select("id, ro_no").single()
  if (error) return dbProblem(error, "repair order", values)

  revalidatePath("/repair-orders")
  if (input.mechanicIds.length) {
    const assigned = await supabase.rpc("set_repair_order_mechanics", { p_repair_order_id: data.id, p_employee_ids: input.mechanicIds })
    if (assigned.error) {
      console.error(`repair order mechanics save failed: ${assigned.error.code ?? "unknown"}.`)
      return {
        ok: true,
        data: { message: `${data.ro_no} was added, but the mechanics could not be assigned. Edit it to try again.`, next: `/repair-orders/${data.id}/edit` },
      }
    }
  }
  return { ok: true, data: { message: `${data.ro_no} was added.`, next: `/repair-orders/${data.id}` } }
}

export async function updateRepairOrder(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  const user = await requireRole(rolesFor("repairOrders.edit"))
  const canSeeCosts = can(user.role, "repairOrders.costs")
  const values = orderValues(formData)

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Repair order not found.", values }

  const parsed = parseOrder(values, canSeeCosts)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const row: Database["public"]["Tables"]["repair_orders"]["Update"] = {
    customer_id: input.customerId,
    vehicle_id: input.vehicleId,
    ro_date: input.roDate,
    doc_no: input.docNo,
    reported_problem: input.reportedProblem,
    scope_of_repair: input.scopeOfRepair,
    is_warranty: input.isWarranty,
    labor_charge: input.laborCharge,
    mobilization: input.mobilization,
    miscellaneous: input.miscellaneous,
    remarks: input.remarks,
  }
  if (canSeeCosts && input.mechanicOvertime !== null) row.mechanic_overtime = input.mechanicOvertime

  const supabase = await createClient()
  // The database only lets a pending order be edited, so a completed or cancelled one returns no row here.
  const { data, error } = await supabase.from("repair_orders").update(row).eq("id", id.data).is("deleted_at", null).select("id, ro_no")
  if (error) return dbProblem(error, "repair order", values)
  if (!data?.length) return { ok: false, error: "This repair order can no longer be edited. Reopen it first.", values }
  const roNo = data[0].ro_no

  // Mechanics: one database call sets the whole list (it also lets Staff take someone off, which a plain update cannot).
  const assigned = await supabase.rpc("set_repair_order_mechanics", { p_repair_order_id: id.data, p_employee_ids: input.mechanicIds })
  if (assigned.error) return dbProblem(assigned.error, "repair order", values)

  revalidatePath("/repair-orders")
  revalidatePath(`/repair-orders/${id.data}`)
  return { ok: true, data: { message: `${roNo} was updated.`, next: `/repair-orders/${id.data}` } }
}

/** Soft delete of a pending order: it leaves the lists; its payments and the History stay in the records. */
export async function deleteRepairOrder(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("repairOrders.delete"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Repair order not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("repair_orders")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, "repair order", {})
  if (!data?.length) return { ok: false, error: "Only a pending repair order can be deleted." }

  revalidatePath("/repair-orders")
  return { ok: true, data: { message: "The repair order was deleted.", next: "/repair-orders" } }
}

/** Complete, cancel (with a reason) or reopen, always through the database's workflow function. */
export async function changeRepairOrderStatus(
  rawId: string,
  to: "completed" | "cancelled" | "pending",
  reason?: string
): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor(to === "completed" ? "repairOrders.complete" : "repairOrders.cancel"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Repair order not found." }

  let remarks: string | undefined
  if (to === "cancelled") {
    const parsed = cancelReasonSchema.safeParse(reason ?? "")
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Write why it is cancelled.", fieldErrors: { reason: [parsed.error.issues[0]?.message ?? "Write why it is cancelled."] } }
    remarks = parsed.data
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("transition_status", { p_entity: "repair_order", p_id: id.data, p_to: to, p_remarks: remarks })
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Your role cannot make this change." }
    if (error.code === "P0002") return { ok: false, error: "Repair order not found." }
    if (error.code === "23514" && error.message.includes("pending expenses")) return { ok: false, error: "The order has pending expenses. Complete or cancel them first." }
    if (error.code === "23514" && error.message.includes("fully paid")) return { ok: false, error: "The order must be fully paid before it can be completed." }
    if (error.code === "23514") return { ok: false, error: "This repair order is already in that state. Refresh the page." }
    console.error(`repair order status change failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The status could not be changed. Try again." }
  }

  revalidatePath("/repair-orders")
  revalidatePath(`/repair-orders/${id.data}`)
  const message = to === "completed" ? "The repair order was completed." : to === "cancelled" ? "The repair order was cancelled." : "The repair order was reopened."
  return { ok: true, data: { message } }
}

// ---------------------------------------------------------------------------------------------
// Payments. Everyone signed in records one (a cancelled order refuses them); only back office deletes.
// ---------------------------------------------------------------------------------------------

export async function addPayment(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("payments.edit"))
  const values = typed(formData, PAYMENT_FIELDS)

  const parsed = paymentSchema.safeParse({ ...values, repairOrderId: String(formData.get("repairOrderId") ?? "") })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.from("payments").insert({
    repair_order_id: input.repairOrderId,
    paid_on: input.paidOn,
    amount: input.amount,
    reference: input.reference,
    notes: input.notes,
  })
  if (error) {
    if (error.code === "42501") return { ok: false, error: "A payment cannot be added to a cancelled or missing repair order.", values }
    if (error.code === "23514" && error.message.includes("no balance")) return { ok: false, error: "This repair order has no balance left to pay.", values }
    return dbProblem(error, "payment", values)
  }

  revalidatePath("/repair-orders")
  revalidatePath(`/repair-orders/${input.repairOrderId}`)
  return { ok: true, data: { message: "The payment was added.", next: `/repair-orders/${input.repairOrderId}` } }
}

/** Soft delete: the payment leaves the order's total; the History keeps it. */
export async function deletePayment(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("payments.delete"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Payment not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("payments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("repair_order_id")
  if (error) {
    if (error.code === "23514") return { ok: false, error: "Payments cannot be deleted after the repair order is completed. Reopen it first." }
    return dbProblem(error, "payment", {})
  }
  if (!data?.length) return { ok: false, error: "Payment not found, or its repair order is cancelled." }

  revalidatePath("/repair-orders")
  revalidatePath(`/repair-orders/${data[0].repair_order_id}`)
  return { ok: true, data: { message: "The payment was deleted." } }
}
