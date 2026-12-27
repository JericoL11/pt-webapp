"use server"

import { dailyRateMessage } from "@/features/expenses/daily-rate-message"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { ActionResult, Saved } from "@/lib/action-result"
import { can, rolesFor } from "@/lib/dal/permissions"
import { getCurrentUser, requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { getAvailability, getBusyEmployeeIds, getCalendarTasks, getOrderMechanics, type OrderMechanic, type Availability, type TaskRow } from "./scheduler.queries"
import { cancelReasonSchema, createTaskSchema, customerOf, orderOf, updateTaskSchema } from "./scheduler.schema"
import { timeLabel } from "./week"

const FIELDS = ["taskDate", "startTime", "endTime", "kind", "repairOrderId", "customerId", "title", "location", "notes"] as const

/** What the user typed, to refill the form after an error. The chosen employees are joined with commas. */
function typed(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {}
  for (const key of FIELDS) values[key] = String(formData.get(key) ?? "")
  values.employeeId = String(formData.get("employeeId") ?? "")
  values.employeeIds = formData.getAll("employeeIds").map(String).join(",")
  return values
}

type DbError = { code?: string; message: string }

function dbProblem(error: DbError, values: Record<string, string>): ActionResult<never> {
  if (error.code === "42501") return { ok: false, error: "You are not allowed to do this, or the task is no longer pending.", values }
  if (error.code === "23503") return { ok: false, error: "Choose the employee, repair order and customer from the lists.", values }
  if (error.code === "23514" && error.message.includes("system account")) return { ok: false, error: "A system account cannot be given a task. Choose a real employee.", values }
  if (error.code === "23514") return { ok: false, error: "The end time must be after the start time.", values }
  console.error(`task save failed: ${error.code ?? "unknown"}.`)
  return { ok: false, error: "The task could not be saved. Try again.", values }
}

function invalid(error: z.ZodError, values: Record<string, string>): ActionResult<never> {
  return { ok: false, error: "Check the fields below.", fieldErrors: z.flattenError(error).fieldErrors, values }
}

/** Minutes since midnight for "08:30", with a task that has no end lasting an hour. Null for a task with no start (all day). */
function span(start: string | null, end: string | null): [number, number] | null {
  if (!start) return null
  const s = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5))
  const e = end ? Number(end.slice(0, 2)) * 60 + Number(end.slice(3, 5)) : s + 60
  return [s, e]
}

/**
 * Names of the employees who already have a task that overlaps (same day, both timed). A warning only: the task is saved anyway,
 * because two people may share a job, or an overlap may be intended.
 */
async function overlapsWith(date: string, start: string | null, end: string | null, employeeIds: string[], ignoreIds: string[]): Promise<string[]> {
  const mine = span(start, end)
  if (!mine || employeeIds.length === 0) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from("schedule_tasks").select("id, employee_id, start_time, end_time")
    .eq("task_date", date).in("employee_id", employeeIds).neq("status", "cancelled").is("deleted_at", null).limit(500)
  const busy = new Set<string>()
  for (const t of data ?? []) {
    if (ignoreIds.includes(t.id)) continue
    const theirs = span(t.start_time, t.end_time)
    if (theirs && mine[0] < theirs[1] && theirs[0] < mine[1]) busy.add(t.employee_id)
  }
  if (busy.size === 0) return []
  const { data: people } = await supabase.from("employees").select("first_name, last_name").in("id", [...busy])
  return (people ?? []).map((p) => `${p.first_name} ${p.last_name}`.trim())
}

/** A repair order task is for mechanics and helpers (field staff) only. Returns a message when one of the people is not, otherwise null. */
async function notFieldStaff(supabase: Awaited<ReturnType<typeof createClient>>, employeeIds: string[]): Promise<string | null> {
  const { data } = await supabase.from("employees").select("id, employee_type").in("id", employeeIds)
  return (data ?? []).some((e) => e.employee_type !== "field") ? "A repair order task is for mechanics and helpers only." : null
}

const warning = (names: string[], start: string | null) =>
  names.length ? ` ${names.join(", ")} already ${names.length === 1 ? "has" : "have"} a task around ${timeLabel(start)}.` : ""

function refresh(repairOrderId: string | null, id?: string) {
  revalidatePath("/scheduler")
  if (id) revalidatePath(`/scheduler/${id}`)
  // A task on an order makes or moves its daily rate expense.
  revalidatePath("/expenses", "layout")
  revalidatePath("/repair-orders", "layout")
}

/** Add a task for each chosen employee. A new task always starts pending. */
export async function createTasks(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved & { ids: string[] }>> {
  await requireRole(rolesFor("scheduler.assign"))
  const values = typed(formData)
  const parsed = createTaskSchema.safeParse({ ...values, employeeIds: formData.getAll("employeeIds").map(String) })
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  if (orderOf(input)) {
    const problem = await notFieldStaff(supabase, input.employeeIds)
    if (problem) return { ok: false, error: problem, fieldErrors: { employeeIds: [problem] }, values }
  }
  const { data, error } = await supabase
    .from("schedule_tasks")
    .insert(input.employeeIds.map((employee_id) => ({
      employee_id, task_date: input.taskDate, start_time: input.startTime, end_time: input.endTime,
      repair_order_id: orderOf(input), customer_id: customerOf(input), title: input.title, location: input.location, notes: input.notes,
    })))
    .select("id")
  if (error) return dbProblem(error, values)

  const ids = data.map((t) => t.id)
  const busy = await overlapsWith(input.taskDate, input.startTime, input.endTime, input.employeeIds, ids)
  refresh(orderOf(input))
  const message = (ids.length === 1 ? "The task was added." : `${ids.length} tasks were added.`) + warning(busy, input.startTime)
    + (orderOf(input) ? await dailyRateMessage(input.employeeIds, input.taskDate) : "")
  return { ok: true, data: { ids, message, next: ids.length === 1 ? `/scheduler/${ids[0]}` : "/scheduler" } }
}

export async function updateTask(_prev: ActionResult<Saved> | null, formData: FormData): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("scheduler.assign"))
  const values = typed(formData)
  const id = z.uuid().safeParse(formData.get("id"))
  if (!id.success) return { ok: false, error: "Task not found.", values }
  const parsed = updateTaskSchema.safeParse(values)
  if (!parsed.success) return invalid(parsed.error, values)
  const input = parsed.data

  const supabase = await createClient()
  if (orderOf(input)) {
    const problem = await notFieldStaff(supabase, [input.employeeId])
    if (problem) return { ok: false, error: problem, fieldErrors: { employeeId: [problem] }, values }
  }
  const { data, error } = await supabase
    .from("schedule_tasks")
    .update({
      employee_id: input.employeeId, task_date: input.taskDate, start_time: input.startTime, end_time: input.endTime,
      repair_order_id: orderOf(input), customer_id: customerOf(input), title: input.title, location: input.location, notes: input.notes,
    })
    .eq("id", id.data).eq("status", "pending").is("deleted_at", null)
    .select("id")
  if (error) return dbProblem(error, values)
  if (!data.length) return { ok: false, error: "Only a pending task can be edited. Refresh the page.", values }

  const busy = await overlapsWith(input.taskDate, input.startTime, input.endTime, [input.employeeId], [id.data])
  refresh(orderOf(input), id.data)
  const daily = orderOf(input) ? await dailyRateMessage([input.employeeId], input.taskDate) : ""
  return { ok: true, data: { message: `The task was updated.${warning(busy, input.startTime)}${daily}`, next: `/scheduler/${id.data}` } }
}

/** Soft delete of a pending task: it leaves the calendar; the History keeps it. */
export async function deleteTask(rawId: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("scheduler.assign"))
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Task not found." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("schedule_tasks").update({ deleted_at: new Date().toISOString() })
    .eq("id", id.data).eq("status", "pending").is("deleted_at", null).select("id, repair_order_id, task_date")
  if (error) {
    console.error(`task delete failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The task could not be deleted. Try again." }
  }
  if (!data.length) return { ok: false, error: "Only a pending task can be deleted. Refresh the page." }

  refresh(data[0].repair_order_id)
  return { ok: true, data: { message: "The task was deleted.", next: `/scheduler?week=${data[0].task_date}` } }
}

/**
 * Complete, cancel or reopen. Everyone signed in may ask to complete (the database allows it for back office and, for Staff, only
 * for their own task); cancelling and reopening are for back office.
 */
export async function changeTaskStatus(rawId: string, to: "completed" | "cancelled" | "pending", reason?: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor(to === "completed" ? "scheduler.view" : "scheduler.cancel"))
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Task not found." }

  let remarks: string | undefined
  if (to === "cancelled") {
    const parsed = cancelReasonSchema.safeParse(reason ?? "")
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Write why it is cancelled.", fieldErrors: { reason: [parsed.error.issues[0]?.message ?? "Write why it is cancelled."] } }
    remarks = parsed.data
  }

  // Completing a mechanic's task needs a service note (the database checks it); the note travels as the remarks.
  if (to === "completed") {
    const note = (reason ?? "").trim()
    if (note.length > 1000) return { ok: false, error: "The service note is too long (1,000 characters at most).", fieldErrors: { reason: ["The service note is too long."] } }
    remarks = note || undefined
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("transition_status", { p_entity: "schedule_task", p_id: id.data, p_to: to, p_remarks: remarks })
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Your role cannot make this change." }
    if (error.code === "P0002") return { ok: false, error: "Task not found." }
    if (error.code === "23514" && error.message.includes("cannot be reopened")) return { ok: false, error: "This task belongs to a completed or cancelled repair order, so it cannot be reopened." }
    if (error.code === "23514" && error.message.includes("service note")) return { ok: false, error: "Write a service note to complete a mechanic's task.", fieldErrors: { reason: ["Write a service note."] } }
    if (error.code === "23514") return { ok: false, error: "This task is already in that state. Refresh the page." }
    console.error(`task status change failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The status could not be changed. Try again." }
  }

  revalidatePath("/scheduler")
  revalidatePath(`/scheduler/${id.data}`)
  const message = to === "completed" ? "The task was completed." : to === "cancelled" ? "The task was cancelled." : "The task was reopened."
  return { ok: true, data: { message } }
}

/**
 * Correct the service note of a completed task (the report summary). Back office, or the person the task is assigned to; the database
 * checks again, keeps the History of every version and refuses a blank note on a mechanic's or helper's task.
 */
export async function updateServiceNote(rawId: string, rawNote: string): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("scheduler.view"))
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { ok: false, error: "Task not found." }
  const note = (rawNote ?? "").trim()
  if (note.length > 1000) return { ok: false, error: "The service note is too long (1,000 characters at most).", fieldErrors: { note: ["The service note is too long."] } }

  const supabase = await createClient()
  const { error } = await supabase.rpc("update_task_service_note", { p_id: id.data, p_note: note })
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Your role cannot make this change." }
    if (error.code === "P0002") return { ok: false, error: "Task not found." }
    if (error.code === "23514" && error.message.includes("service note is required")) return { ok: false, error: "Write a service note.", fieldErrors: { note: ["Write a service note."] } }
    if (error.code === "23514") return { ok: false, error: "Only a completed task has a service note. Refresh the page." }
    console.error(`service note update failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The service note could not be saved. Try again." }
  }

  revalidatePath("/scheduler")
  revalidatePath(`/scheduler/${id.data}`)
  revalidatePath("/repair-orders", "layout")
  return { ok: true, data: { message: "The service note was updated." } }
}

const rescheduleSchema = z.object({
  id: z.uuid(), employeeId: z.uuid(),
  taskDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(), endTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
})

/** Move a pending task to another day, time or person (drag and drop on the calendar). Nothing else about the task changes. */
export async function rescheduleTask(input: z.input<typeof rescheduleSchema>): Promise<ActionResult<Saved>> {
  await requireRole(rolesFor("scheduler.assign"))
  const parsed = rescheduleSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "The task could not be moved. Try again." }
  const { id, employeeId, taskDate, startTime, endTime } = parsed.data
  if (endTime && (!startTime || endTime <= startTime)) return { ok: false, error: "The end time must be after the start time." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("schedule_tasks")
    .update({ employee_id: employeeId, task_date: taskDate, start_time: startTime, end_time: endTime })
    .eq("id", id).eq("status", "pending").is("deleted_at", null)
    .select("id, repair_order_id")
  if (error) {
    console.error(`task move failed: ${error.code ?? "unknown"}.`)
    return { ok: false, error: "The task could not be moved. Try again." }
  }
  if (!data.length) return { ok: false, error: "Only a pending task can be moved. Refresh the page." }

  const busy = await overlapsWith(taskDate, startTime, endTime, [employeeId], [id])
  refresh(data[0].repair_order_id, id)
  return { ok: true, data: { message: `The task was moved.${warning(busy, startTime)}`, next: `/scheduler/${id}` } }
}

const loadSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  employeeId: z.uuid().optional(), position: z.enum(["mechanic", "helper"]).optional(),
})

/** The calendar asks for the tasks of the period on screen (and again after a move or a filter change). A read, but the browser calls it, so it checks the role itself. */
export async function loadCalendarTasks(input: z.input<typeof loadSchema>): Promise<{ ok: true; tasks: TaskRow[]; truncated: boolean } | { ok: false }> {
  await requireRole(rolesFor("scheduler.assign"))
  const parsed = loadSchema.safeParse(input)
  if (!parsed.success) return { ok: false }
  const { from, to, employeeId, position } = parsed.data
  const { tasks, truncated } = await getCalendarTasks(from, to, { employeeId, position })
  return { ok: true, tasks, truncated }
}

/** Who is open for scheduling on a day (the repair order form shows it next to the date). A read the browser calls, so it checks the role itself. */
export async function loadAvailability(date: string): Promise<{ ok: true; availability: Availability } | { ok: false }> {
  await requireRole(rolesFor("scheduler.assign"))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false }
  return { ok: true, availability: await getAvailability(date) }
}

/** Who already has a task on a day, so the Add task window offers only the people who are free. A read the browser calls, so it checks the role itself. */
export async function loadBusyEmployees(date: string): Promise<{ ok: true; ids: string[] } | { ok: false }> {
  await requireRole(rolesFor("scheduler.assign"))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false }
  return { ok: true, ids: await getBusyEmployeeIds(date) }
}

/**
 * The mechanics and helpers on a repair order, for the expense form. A read the browser calls. Staff cannot see other people's tasks,
 * so for them (and for anyone signed out) the answer is simply "not available" and the form shows nothing.
 */
export async function loadOrderMechanics(repairOrderId: string): Promise<{ ok: true; people: OrderMechanic[] } | { ok: false }> {
  const user = await getCurrentUser()
  if (!user || !can(user.role, "scheduler.assign")) return { ok: false }
  if (!z.uuid().safeParse(repairOrderId).success) return { ok: false }
  return { ok: true, people: await getOrderMechanics(repairOrderId) }
}
