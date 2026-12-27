"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { attachmentSchema, cancelReasonSchema, expenseSchema, type AttachmentInput } from "./expenses.schema"

const BUCKET = "expense-attachments"
const EXPENSE_FIELDS = ["repairOrderId", "expenseDate", "category", "amount", "description", "mechanicId", "hours"] as const

/** What the user typed, to refill the form after an error. */
function typed(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {}
  for (const key of EXPENSE_FIELDS) values[key] = String(formData.get(key) ?? "")
  return values
}

type DbError = { code?: string; message: string }

function dbProblem(error: DbError, values: Record<string, string>): ActionResult<never> {
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this, or the expense is no longer pending.", values }
  if (error.code === "23514" && error.message.includes("no more expenses")) return { ok: false, error: "That repair order is completed or cancelled, so it takes no more expenses.", values }
  if (error.code === "23503") return { ok: false, error: "Choose a repair order from the list, or leave it blank for shop overhead.", values }
  console.error(`expense save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: "The expense could not be saved. Try again.", values }
}

type ExpenseValues = z.infer<typeof expenseSchema>

/** Overtime is written only by the database function, which works out the amount from the mechanic's daily rate. */
async function saveOvertime(input: ExpenseValues, values: Record<string, string>, id?: string): Promise<{ id: string } | ActionResult<never>> {
  await requireRole(rolesFor("expenses.overtime"))
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("save_overtime_expense", {
    p_expense_date: input.expenseDate,
    p_mechanic_id: input.mechanicId,
    p_hours: input.hours,
    p_repair_order_id: input.repairOrderId ?? undefined,
    p_description: input.description ?? undefined,
    p_id: id,
  })
  if (error) {
    if (error.code === "P0001") return { ok: false, error: "Check the fields below.", fieldErrors: { mechanicId: ["This mechanic has no daily rate yet. Add it on their record first."] }, values }
    if (error.code === "P0002") return { ok: false, error: "Only a pending expense can be edited. Refresh the page.", values }
    if (error.code === "23505") return { ok: false, error: "Check the fields below.", fieldErrors: { mechanicId: ["This mechanic already has overtime on this repair order. Edit that record instead."] }, values }
    return dbProblem(error, values)
  }
  return { id: data }
}

function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(error).fieldErrors, values }
}

/** Create an expense. It always starts pending; a Manager, Admin or Service Admin completes it later. */
export async function createExpense(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved & { id: string }>> {
  await requireRole(rolesFor("expenses.create"))
  const values = typed(formData)
  const parsed = expenseSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  if (input.category === "overtime") {
    const saved = await saveOvertime(input, values)
    if ("ok" in saved) return saved
    revalidatePath("/expenses")
    if (input.repairOrderId) revalidatePath(`/repair-orders/${input.repairOrderId}`)
    return { ok: true, data: { id: saved.id, message: "The expense was added.", next: `/expenses/${saved.id}` } }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("expenses")
    .insert({
      repair_order_id: input.repairOrderId,
      expense_date: input.expenseDate,
      category: input.category,
      amount: input.amount,
      description: input.description,
    })
    .select("id")
    .single()
  if (error) return dbProblem(error, values)

  revalidatePath("/expenses")
  if (input.repairOrderId) revalidatePath(`/repair-orders/${input.repairOrderId}`)
  return { ok: true, data: { id: data.id, message: "The expense was added.", next: `/expenses/${data.id}` } }
}

export async function updateExpense(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("expenses.edit"))
  const values = typed(formData)
  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Expense not found.", values }
  const parsed = expenseSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  if (input.category === "overtime") {
    const saved = await saveOvertime(input, values, id.data)
    if ("ok" in saved) return saved
    revalidatePath("/expenses")
    revalidatePath(`/expenses/${id.data}`)
    if (input.repairOrderId) revalidatePath(`/repair-orders/${input.repairOrderId}`)
    return { ok: true, data: { message: "The expense was updated.", next: `/expenses/${id.data}` } }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("expenses")
    .update({
      repair_order_id: input.repairOrderId,
      expense_date: input.expenseDate,
      category: input.category,
      amount: input.amount,
      description: input.description,
    })
    .eq("id", id.data)
    .eq("status", "pending")
    .is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, values)
  if (!data.length) return { ok: false, error: "Only a pending expense can be edited. Refresh the page.", values }

  revalidatePath("/expenses")
  revalidatePath(`/expenses/${id.data}`)
  if (input.repairOrderId) revalidatePath(`/repair-orders/${input.repairOrderId}`)
  return { ok: true, data: { message: "The expense was updated.", next: `/expenses/${id.data}` } }
}

/** Soft delete of a pending expense: it leaves the list; the History keeps it. */
export async function deleteExpense(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("expenses.edit"))
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Expense not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("expenses")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .eq("status", "pending")
    .is("deleted_at", null)
    .select("id, repair_order_id")
  if (error) {
    console.error(`expense delete failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The expense could not be deleted. Try again." }
  }
  if (!data.length) return { ok: false, error: "Only a pending expense can be deleted. Refresh the page." }

  revalidatePath("/expenses")
  if (data[0].repair_order_id) revalidatePath(`/repair-orders/${data[0].repair_order_id}`)
  return { ok: true, data: { message: "The expense was deleted.", next: "/expenses" } }
}

export async function changeExpenseStatus(
  rawId: string,
  to: "completed" | "cancelled" | "pending",
  reason?: string
): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor(to === "completed" ? "expenses.complete" : "expenses.cancel"))
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Expense not found." }

  let remarks: string | undefined
  if (to === "cancelled") {
    const parsed = cancelReasonSchema.safeParse(reason ?? "")
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Write why it is cancelled."
      return { ok: false, error: message, fieldErrors: { reason: [message] } }
    }
    remarks = parsed.data
  } else if (to === "completed") {
    // The optional summary note written in the Complete window.
    const note = (reason ?? "").trim()
    if (note.length > 1000) {
      return { ok: false, error: "The summary note is too long (1,000 characters at most).", fieldErrors: { reason: ["The summary note is too long."] } }
    }
    remarks = note || undefined
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("transition_status", { p_entity: "expense", p_id: id.data, p_to: to, p_remarks: remarks })
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Your role cannot make this change." }
    if (error.code === "P0002") return { ok: false, error: "Expense not found." }
    if (error.code === "23505") return { ok: false, error: "This mechanic already has another overtime record on this repair order, so this one cannot be reopened." }
    if (error.code === "23514" && error.message.includes("fully paid")) return { ok: false, error: "The repair order must be fully paid before this expense can be completed." }
    if (error.code === "23514" && error.message.includes("cannot be reopened")) return { ok: false, error: "This expense belongs to a completed or cancelled repair order, so it cannot be reopened." }
    if (error.code === "23514") return { ok: false, error: "This expense is already in that state. Refresh the page." }
    console.error(`expense status change failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The status could not be changed. Try again." }
  }

  revalidatePath("/expenses")
  revalidatePath(`/expenses/${id.data}`)
  revalidatePath("/repair-orders", "layout")
  const message = to === "completed" ? "The expense was completed." : to === "cancelled" ? "The expense was cancelled." : "The expense was reopened."
  return { ok: true, data: { message } }
}

/**
 * Write, correct or clear the summary note of a completed expense (back office). A completed expense is locked, so the database
 * has a function that changes only this column; it checks again and keeps the History of every version.
 */
export async function updateExpenseSummary(rawId: string, rawNote: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("expenses.complete"))
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Expense not found." }
  const note = (rawNote ?? "").trim()
  if (note.length > 1000) return { ok: false, error: "The summary note is too long (1,000 characters at most).", fieldErrors: { note: ["The summary note is too long."] } }

  const supabase = await createClient()
  const { error } = await supabase.rpc("update_expense_summary_note", { p_id: id.data, p_note: note })
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Your role cannot make this change." }
    if (error.code === "P0002") return { ok: false, error: "Expense not found." }
    if (error.code === "23514") return { ok: false, error: "Only a completed expense has a summary note. Refresh the page." }
    console.error(`expense summary update failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The summary note could not be saved. Try again." }
  }

  revalidatePath("/expenses")
  revalidatePath(`/expenses/${id.data}`)
  revalidatePath("/repair-orders", "layout")
  return { ok: true, data: { message: "The summary note was updated." } }
}

// ---------------------------------------------------------------------------------------------
// Attachments. The browser uploads the (already shrunk) file straight to the private bucket as the signed-in user, so the
// storage rules apply; these actions then record or remove the row. Nothing here trusts what the browser says about a file
// without checking it against the bucket and the database rules.
// ---------------------------------------------------------------------------------------------

const PATH_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf)$/
const EXTENSION_TYPE: Record<string, AttachmentInput["contentType"]> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" }

/** Record files the browser has just uploaded to this expense's folder. */
export async function recordAttachments(rawExpenseId: string, rawItems: unknown): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("expenseAttachments.add"))
  const expenseId = z.uuid().safeParse(rawExpenseId)
  const items = z.array(attachmentSchema).min(1).max(5).safeParse(rawItems)
  if (!expenseId.success || !items.success) return { ok: false, error: "The files could not be recorded. Try again." }

  const supabase = await createClient()
  const rows = []
  for (const item of items.data) {
    const file = item.path.startsWith(`${expenseId.data}/`) ? item.path.slice(expenseId.data.length + 1) : ""
    const extension = PATH_FILE.exec(file)?.[1]
    if (!extension || EXTENSION_TYPE[extension] !== item.contentType) return { ok: false, error: "A file did not match this expense. Try again." }
    const exists = await supabase.storage.from(BUCKET).exists(item.path)
    if (exists.error || !exists.data) return { ok: false, error: "A file was not found in storage. Try again." }
    rows.push({ expense_id: expenseId.data, storage_path: item.path, file_name: item.fileName, content_type: item.contentType, size_bytes: item.sizeBytes })
  }

  const { error } = await supabase.from("expense_attachments").insert(rows)
  if (error) {
    if (error.code === "23514") return { ok: false, error: "An expense can have at most 5 files." }
    if (error.code === "42501") return { ok: false, error: "Files can only be added to a pending expense you can open." }
    console.error(`expense attachment save failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The files could not be recorded. Try again." }
  }

  revalidatePath(`/expenses/${expenseId.data}`)
  return { ok: true, data: { message: rows.length === 1 ? "The file was added." : `${rows.length} files were added.` } }
}

/** Remove one file from a pending expense (back office). The row is soft-deleted, then the file leaves the bucket. */
export async function removeAttachment(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("expenseAttachments.remove"))
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "File not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("expense_attachments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data)
    .is("deleted_at", null)
    .select("expense_id, storage_path")
  if (error) {
    console.error(`expense attachment remove failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The file could not be removed. Try again." }
  }
  if (!data.length) return { ok: false, error: "Only a file on a pending expense can be removed. Refresh the page." }

  const removed = await supabase.storage.from(BUCKET).remove([data[0].storage_path])
  if (removed.error) console.error(`expense file delete failed: ${removed.error.message}`)

  revalidatePath(`/expenses/${data[0].expense_id}`)
  return { ok: true, data: { message: "The file was removed." } }
}

/** Correct the hours behind a pending daily rate share; the database splits the day again. Empty goes back to the tasks' hours. */
export async function setDailyRateHours(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("expenses.complete"))
  const values = { hours: String(formData.get("hours") ?? "").trim() }
  const id = z.uuid().safeParse(formData.get("expenseId"))
  if (!id.success) return { ok: false, error: "Expense not found.", values }
  const hours = values.hours === "" ? undefined : Number(values.hours)
  if (hours !== undefined && !(hours > 0 && hours <= 24)) {
    return { ok: false, error: "Check the fields below.", fieldErrors: { hours: ["Enter hours above 0, at most 24."] }, values }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("set_daily_rate_hours", { p_expense_id: id.data, p_hours: hours })
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Your role cannot make this change.", values }
    if (error.code === "P0002") return { ok: false, error: "Only a pending daily rate can be changed. Refresh the page.", values }
    console.error(`daily rate hours failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The hours could not be saved. Try again.", values }
  }
  revalidatePath("/expenses", "layout")
  revalidatePath("/repair-orders", "layout")
  return { ok: true, data: { message: "The hours were saved.", next: `/expenses/${id.data}` } }
}
