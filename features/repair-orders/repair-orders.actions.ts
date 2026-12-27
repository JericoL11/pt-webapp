"use server"

import { dailyRateMessage } from "@/features/expenses/daily-rate-message"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import type { Database } from "@/lib/supabase/database.types"
import { createClient } from "@/lib/supabase/server"
import { cancelReasonSchema, discountSchema, laborSchema, paymentSchema, repairOrderSchema } from "./repair-orders.schema"

const ORDER_FIELDS = [
  "customerId", "vehicleId", "roNo", "roDate", "docNo", "reportedProblem", "scopeOfRepair",
  "mobilization", "miscellaneous", "remarks",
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
  if (error.code === "23505" && error.message.includes("repair_orders_ro_no_key")) {
    const message = "Another repair order already uses this RO number."
    return { ok: false, error: message, fieldErrors: { roNo: [message] }, values }
  }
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
  }
}

function parseOrder(values: Record<string, string>) {
  return repairOrderSchema.safeParse({ ...values, isWarranty: values.isWarranty === "on" })
}

type OrderInsert = Database["public"]["Tables"]["repair_orders"]["Insert"]

export async function createRepairOrder(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  const user = await requireRole(rolesFor("repairOrders.edit"))
  const values: Record<string, string> = orderValues(formData)

  // Mechanics ticked beside the form are scheduled on the order's date when it is saved (back office only).
  const mechanicIds = formData.getAll("mechanicIds").map(String)
  values.mechanicIds = mechanicIds.join(",")
  const idsOk = z.array(z.uuid()).max(50).safeParse(mechanicIds)
  if (!idsOk.success) return { ok: false, error: "Check the mechanics you chose.", values }
  if (mechanicIds.length > 0 && !can(user.role, "scheduler.assign")) {
    return { ok: false, error: "You are not allowed to schedule mechanics. Save the order without them.", values }
  }

  const parsed = parseOrder(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const row: OrderInsert = {
    customer_id: input.customerId,
    vehicle_id: input.vehicleId,
    ro_no: input.roNo,
    ro_date: input.roDate,
    doc_no: input.docNo,
    reported_problem: input.reportedProblem,
    scope_of_repair: input.scopeOfRepair,
    is_warranty: input.isWarranty,
    mobilization: input.mobilization,
    miscellaneous: input.miscellaneous,
    remarks: input.remarks,
  }

  // The RO number is typed from the paper repair order; the database refuses one already used by a live order and gives the
  // transaction number (2026-0001, …), which never changes.
  const supabase = await createClient()
  const { data, error } = await supabase.from("repair_orders").insert(row).select("id, ro_no").single()
  if (error) return dbProblem(error, "repair order", values)

  revalidatePath("/repair-orders")
  if (mechanicIds.length === 0) return { ok: true, data: { message: `${data.ro_no} was added.`, next: `/repair-orders/${data.id}` } }

  // One all-day task per mechanic on the order's date, tied to the order. Times and notes can be set later by editing the task.
  const title = (input.reportedProblem ?? "").split("\n")[0].trim().slice(0, 120) || "Work on the repair order"
  const scheduled = await supabase
    .from("schedule_tasks")
    .insert(mechanicIds.map((employee_id) => ({ employee_id, task_date: input.roDate, repair_order_id: data.id, title })))
    .select("id")
  revalidatePath("/scheduler", "layout")
  if (scheduled.error) {
    console.error(`repair order tasks save failed: ${scheduled.error.code ?? "unknown"}.`)
    return { ok: true, data: { message: `${data.ro_no} was added, but the mechanics could not be scheduled. Open it and use Add task.`, next: `/repair-orders/${data.id}` } }
  }
  const n = scheduled.data.length
  revalidatePath("/expenses", "layout")
  return { ok: true, data: { message: `${data.ro_no} was added and ${n} ${n === 1 ? "mechanic was" : "mechanics were"} scheduled.${await dailyRateMessage(mechanicIds, input.roDate)}`, next: `/repair-orders/${data.id}` } }
}

export async function updateRepairOrder(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("repairOrders.edit"))
  const values = orderValues(formData)

  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Repair order not found.", values }

  const parsed = parseOrder(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const row: Database["public"]["Tables"]["repair_orders"]["Update"] = {
    customer_id: input.customerId,
    vehicle_id: input.vehicleId,
    ro_no: input.roNo,
    ro_date: input.roDate,
    doc_no: input.docNo,
    reported_problem: input.reportedProblem,
    scope_of_repair: input.scopeOfRepair,
    is_warranty: input.isWarranty,
    mobilization: input.mobilization,
    miscellaneous: input.miscellaneous,
    remarks: input.remarks,
  }

  const supabase = await createClient()
  // The database only lets a pending order be edited, so a completed or cancelled one returns no row here.
  const { data, error } = await supabase.from("repair_orders").update(row).eq("id", id.data).is("deleted_at", null).select("id, ro_no")
  if (error) return dbProblem(error, "repair order", values)
  if (!data?.length) return { ok: false, error: "This repair order is completed or cancelled, so it can no longer be edited.", values }
  const roNo = data[0].ro_no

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
  // Cancelling or deleting an order cancels its pending tasks, so the Scheduler changes too; deleting also removes its expenses.
  revalidatePath("/scheduler", "layout")
  revalidatePath("/expenses")
  return { ok: true, data: { message: "The repair order was deleted.", next: "/repair-orders" } }
}

/** Complete or cancel (with a reason), always through the database's workflow function. A finished order is never reopened. */
export async function changeRepairOrderStatus(
  rawId: string,
  to: "completed" | "cancelled" | "pending",
  reason?: string
): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor(to === "completed" ? "repairOrders.complete" : "repairOrders.cancel"))
  // A finished order stays finished (the database refuses it too).
  if (to === "pending") return { ok: false, error: "A completed or cancelled repair order cannot be reopened." }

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
    if (error.code === "23514" && error.message.includes("pending tasks")) return { ok: false, error: "The order has pending tasks. Complete or cancel them first." }
    if (error.code === "23514" && error.message.includes("already paid")) return { ok: false, error: "The total cannot be less than what was already paid." }
    if (error.code === "23514" && error.message.includes("fully paid")) return { ok: false, error: "The order must be fully paid before it can be completed." }
    if (error.code === "23514") return { ok: false, error: "This repair order is already in that state. Refresh the page." }
    console.error(`repair order status change failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The status could not be changed. Try again." }
  }

  revalidatePath("/repair-orders")
  // Cancelling or deleting an order cancels its pending tasks, so the Scheduler changes too.
  revalidatePath("/scheduler", "layout")
  revalidatePath(`/repair-orders/${id.data}`)
  const message = to === "completed" ? "The repair order was completed." : "The repair order was cancelled."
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
    if (error.code === "23514") return { ok: false, error: "Payments cannot be deleted after the repair order is completed." }
    return dbProblem(error, "payment", {})
  }
  if (!data?.length) return { ok: false, error: "Payment not found, or its repair order is cancelled." }

  revalidatePath("/repair-orders")
  revalidatePath(`/repair-orders/${data[0].repair_order_id}`)
  return { ok: true, data: { message: "The payment was deleted." } }
}

// ---------------------------------------------------------------------------------------------
// Charges (spare parts and labor) and the discount. Both only while the order is pending (the database refuses otherwise).
// ---------------------------------------------------------------------------------------------

const BELOW_PAID = "The total cannot be less than what was already paid. Delete a payment first."
const LOCKED = "This repair order is completed or cancelled, so its charges can no longer change."

function refreshOrder(id: string) {
  revalidatePath("/repair-orders")
  revalidatePath(`/repair-orders/${id}`)
}

export async function addLaborCharge(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("repairOrders.edit"))
  const values = typed(formData, ["chargeType", "description", "quantity", "amount"])

  const parsed = laborSchema.safeParse({ ...values, quantity: values.chargeType === "parts" ? values.quantity : "1", repairOrderId: String(formData.get("repairOrderId") ?? "") })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.from("repair_order_labor").insert({ repair_order_id: input.repairOrderId, charge_type: input.chargeType, description: input.description, quantity: input.quantity, amount: Math.round(input.quantity * input.amount * 100) / 100 })
  if (error?.code === "23514") return { ok: false, error: LOCKED, values }
  if (error) return dbProblem(error, "charge", values)

  refreshOrder(input.repairOrderId)
  return { ok: true, data: { message: "The charge was added.", next: `/repair-orders/${input.repairOrderId}` } }
}

/** Soft delete: the charge leaves the order's total; the History keeps it. */
export async function deleteLaborCharge(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("repairOrders.edit"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Charge not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("repair_order_labor")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("repair_order_id")
  if (error?.code === "23514") return { ok: false, error: error.message.includes("already paid") ? BELOW_PAID : LOCKED }
  if (error) return dbProblem(error, "charge", {})
  if (!data?.length) return { ok: false, error: "Charge not found." }

  refreshOrder(data[0].repair_order_id)
  return { ok: true, data: { message: "The charge was deleted." } }
}

export async function setDiscount(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("repairOrders.discount"))
  const values = typed(formData, ["percent"])

  const parsed = discountSchema.safeParse({ ...values, repairOrderId: String(formData.get("repairOrderId") ?? "") })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("repair_orders")
    .update({ discount_percent: input.percent })
    .eq("id", input.repairOrderId)
    .is("deleted_at", null)
    .select("id")
  if (error?.code === "23514") return { ok: false, error: BELOW_PAID, fieldErrors: { percent: [BELOW_PAID] }, values }
  if (error) return dbProblem(error, "discount", values)
  if (!data?.length) return { ok: false, error: LOCKED, values }

  refreshOrder(input.repairOrderId)
  return { ok: true, data: { message: input.percent ? "The discount was saved." : "The discount was removed.", next: `/repair-orders/${input.repairOrderId}` } }
}

/** Switches VAT on spare parts and labor on or off. The total and payment status update at once. */
export async function setVat(rawId: string, enabled: boolean): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("repairOrders.edit"))

  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Repair order not found." }

  const supabase = await createClient()
  const { data, error } = await supabase.from("repair_orders").update({ vat_enabled: enabled === true }).eq("id", id.data).is("deleted_at", null).select("id")
  if (error?.code === "23514") return { ok: false, error: error.message.includes("already paid") ? BELOW_PAID : LOCKED }
  if (error) return dbProblem(error, "VAT", {})
  if (!data?.length) return { ok: false, error: LOCKED }

  refreshOrder(id.data)
  return { ok: true, data: { message: enabled ? "VAT was added." : "VAT was removed." } }
}
