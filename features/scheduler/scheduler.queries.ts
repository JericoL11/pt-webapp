import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"
import { LIST_MAX_ROWS } from "@/lib/search-params"
import { hhmm, weekDays } from "./week"

type Workflow = Database["public"]["Enums"]["workflow_status"]

/** The most tasks one week or calendar period returns. The database API hands out at most 1000 rows a request, so they are read page by page. */
const MAX_TASKS = 5000
const PAGE = 1000

/** The position filter on the Calendar: "mechanic" also covers a senior mechanic. */
export type PositionFilter = "mechanic" | "helper"
const POSITIONS: Record<PositionFilter, ("mechanic" | "senior_mechanic" | "helper")[]> = { mechanic: ["mechanic", "senior_mechanic"], helper: ["helper"] }
const MAX_EMPLOYEES = LIST_MAX_ROWS

export type TaskRow = {
  id: string
  taskDate: string
  startTime: string | null
  endTime: string | null
  employeeId: string
  employeeName: string
  repairOrderId: string | null
  roNo: string | null
  title: string
  location: string | null
  status: Workflow
  /** True for a mechanic or helper: completing their task needs a service note. */
  needsNote: boolean
  serviceNote: string | null
  /** Who the task is for, its own or its repair order's. Filled for the back office calendar and the task page only. */
  customerName?: string | null
}

/** A uuid that matches nobody, so an empty `in (...)` list returns no rows instead of an error. */
const NO_ONE = "00000000-0000-0000-0000-000000000000"

async function idsWithPosition(position: PositionFilter): Promise<string[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("employees").select("id").is("deleted_at", null).in("field_position", POSITIONS[position]).limit(MAX_EMPLOYEES)
  if (error) throw new Error(`Could not load the schedule: ${error.message}`)
  return data.map((e) => e.id)
}

const fullName = (e: { first_name: string; last_name: string }) => `${e.first_name} ${e.last_name}`.trim()

/** Reads ids in chunks, so a long list never makes the address too long. */
async function inChunks<T>(ids: string[], read: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await read(ids.slice(i, i + 100))
    if (error) throw new Error(`Could not load the schedule: ${error.message}`)
    out.push(...(data ?? []))
  }
  return out
}

type DbTask = Database["public"]["Tables"]["schedule_tasks"]["Row"]

/** Turns task rows into what the pages show: the employee's name and the repair order number. */
/** Reads every page of a task query (a fresh query each time, in a stable order) up to MAX_TASKS rows. */
async function readPages(build: () => { range: (from: number, to: number) => PromiseLike<{ data: DbTask[] | null; error: { message: string } | null }> }): Promise<DbTask[]> {
  const rows: DbTask[] = []
  for (let from = 0; from < MAX_TASKS; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1)
    if (error) throw new Error(`Could not load the schedule: ${error.message}`)
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE) break
  }
  return rows
}

async function toRows(tasks: DbTask[], names?: Map<string, string>): Promise<TaskRow[]> {
  const supabase = await createClient()
  const roIds = [...new Set(tasks.map((t) => t.repair_order_id).filter((id): id is string => Boolean(id)))]
  const employeeIds = [...new Set(tasks.map((t) => t.employee_id))]
  const [orders, people] = await Promise.all([
    // Through task_order_refs(): a mechanic cannot read repair orders, only the number of the ones behind their own tasks.
    inChunks(roIds, (chunk) => supabase.rpc("task_order_refs", { p_ids: chunk })),
    inChunks(employeeIds, (chunk) => supabase.from("employees").select("id, first_name, last_name, employee_type").in("id", chunk)),
  ])
  const roNo = new Map(orders.map((o) => [o.id, o.ro_no]))
  const name = new Map([...people.map((p) => [p.id, fullName(p)] as const), ...(names ?? [])])
  const isField = new Map(people.map((p) => [p.id, p.employee_type === "field"]))
  return tasks.map((t) => ({
    id: t.id,
    taskDate: t.task_date,
    startTime: hhmm(t.start_time),
    endTime: hhmm(t.end_time),
    employeeId: t.employee_id,
    employeeName: name.get(t.employee_id) ?? "—",
    repairOrderId: t.repair_order_id,
    roNo: t.repair_order_id ? (roNo.get(t.repair_order_id) ?? null) : null,
    title: t.title,
    location: t.location,
    status: t.status,
    needsNote: isField.get(t.employee_id) ?? false,
    serviceNote: t.service_note,
  }))
}

/** Adds each task's customer (its own, or its repair order's) for the calendar. Back office only: call it after that check. */
async function withCustomers(data: DbTask[], rows: TaskRow[]): Promise<TaskRow[]> {
  const supabase = await createClient()
  const roIds = [...new Set(data.map((t) => t.repair_order_id).filter((id): id is string => Boolean(id)))]
  const orders = await inChunks(roIds, (chunk) => supabase.from("repair_orders").select("id, customer_id").in("id", chunk))
  const orderCustomer = new Map(orders.map((o) => [o.id, o.customer_id]))
  const of = new Map(data.map((t) => [t.id, t.repair_order_id ? orderCustomer.get(t.repair_order_id) : t.customer_id]))
  const ids = [...new Set([...of.values()].filter((id): id is string => Boolean(id)))]
  const customers = await inChunks(ids, (chunk) => supabase.from("customers").select("id, name").in("id", chunk))
  const name = new Map(customers.map((c) => [c.id, c.name]))
  return rows.map((r) => ({ ...r, customerName: name.get(of.get(r.id) ?? "") ?? null }))
}

const byTime = (a: TaskRow, b: TaskRow) => (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.title.localeCompare(b.title)

/**
 * One week of the signed-in person's own tasks, for the Staff view. The database decides what they may see (only tasks assigned to
 * them), so it holds even if this code is wrong. Back office uses the Calendar (getCalendarTasks) instead.
 */
export async function getMyWeek(filters: { week: string; status?: Workflow }) {
  const user = await requireRole(rolesFor("scheduler.view"))
  const supabase = await createClient()
  const days = weekDays(filters.week)
  const data = await readPages(() => {
    let query = supabase
      .from("schedule_tasks")
      .select("*")
      .is("deleted_at", null)
      .gte("task_date", days[0])
      .lte("task_date", days[6])
      .order("task_date")
      .order("start_time", { nullsFirst: true })
      .order("id")
    if (filters.status) query = query.eq("status", filters.status)
    return query
  })
  const tasks = (await toRows(data, new Map([[user.employeeId, user.name]]))).sort((a, b) => a.taskDate.localeCompare(b.taskDate) || byTime(a, b))
  return { days, tasks, truncated: data.length >= MAX_TASKS }
}

export type TaskDetails = TaskRow & {
  /** The status of the repair order it belongs to (null for a simple schedule): a finished order locks its tasks, so they cannot be reopened. */
  roStatus: Workflow | null
  notes: string | null
  /** The customer chosen on a simple schedule. */
  customerId: string | null
  customerName: string | null
  employeeNo: string | null
  createdAt: string
}

/** One task for its page. Staff and mechanics can open only their own (RLS). */
export async function getTask(id: string): Promise<TaskDetails | null> {
  const user = await requireRole(rolesFor("scheduler.view"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("schedule_tasks").select("*").eq("id", id).is("deleted_at", null).maybeSingle()
  if (error) throw new Error(`Could not load the task: ${error.message}`)
  if (!data) return null

  const orderId = data.repair_order_id
  // The customer is shown to back office only, so only they read it.
  const showCustomer = can(user.role, "scheduler.assign")
  const [[row], employee, refs, order] = await Promise.all([
    toRows([data]),
    supabase.from("employees").select("employee_no").eq("id", data.employee_id).maybeSingle(),
    orderId ? supabase.rpc("task_order_refs", { p_ids: [orderId] }) : Promise.resolve({ data: null, error: null }),
    showCustomer && orderId ? supabase.from("repair_orders").select("customer_id").eq("id", orderId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ])
  if (refs.error) throw new Error(`Could not load the task: ${refs.error.message}`)
  const customerId = showCustomer ? (order.data?.customer_id ?? data.customer_id) : null
  const customer = customerId ? await supabase.from("customers").select("name").eq("id", customerId).maybeSingle() : { data: null }
  return { ...row, roStatus: refs.data?.[0]?.status ?? null, notes: data.notes, customerId: data.customer_id, customerName: customer.data?.name ?? null, employeeNo: employee.data?.employee_no ?? null, createdAt: data.created_at }
}

export type FormOptions = {
  employees: { id: string; employeeNo: string; name: string; detail: string; type: "office" | "field" }[]
  repairOrders: { id: string; roNo: string; customerName: string }[]
  customers: { id: string; name: string; isVip: boolean }[]
}

/** The choices on the task form: active employees (real people, not system accounts) and the repair orders still open (plus the one this task already has). */
export async function getFormOptions(keepRepairOrderId?: string | null, keepCustomerId?: string | null): Promise<FormOptions> {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const [employees, orders, customerList] = await Promise.all([
    supabase
      .from("employees")
      .select("id, employee_no, first_name, last_name, employee_type, field_position")
      .is("deleted_at", null)
      .eq("account_type", "user")
      .eq("is_active", true)
      .order("employee_no")
      .limit(MAX_EMPLOYEES),
    supabase.from("repair_orders").select("id, ro_no, customer_id, status").is("deleted_at", null).order("ro_no", { ascending: false }).limit(LIST_MAX_ROWS),
    supabase.from("customers").select("id, name, is_vip, deleted_at").order("name").limit(LIST_MAX_ROWS),
  ])
  if (customerList.error) throw new Error(`Could not load the form: ${customerList.error.message}`)
  if (employees.error) throw new Error(`Could not load the form: ${employees.error.message}`)
  if (orders.error) throw new Error(`Could not load the form: ${orders.error.message}`)

  const open = orders.data.filter((o) => o.status === "pending" || o.id === keepRepairOrderId)
  const customerIds = [...new Set(open.map((o) => o.customer_id))]
  const customers = await inChunks(customerIds, (chunk) => supabase.from("customers").select("id, name").in("id", chunk))
  const customerName = new Map(customers.map((c) => [c.id, c.name]))

  const kind = (e: (typeof employees.data)[number]) => (e.employee_type === "office" ? "Office" : e.field_position === "helper" ? "Helper" : "Mechanic")
  return {
    employees: employees.data.map((e) => ({ id: e.id, employeeNo: e.employee_no, name: fullName(e), detail: `${e.employee_no} · ${kind(e)}`, type: e.employee_type === "office" ? "office" as const : "field" as const })),
    repairOrders: open.map((o) => ({ id: o.id, roNo: o.ro_no, customerName: customerName.get(o.customer_id) ?? "—" })),
    // A deleted customer is offered only to the task that already has it.
    customers: customerList.data.filter((c) => !c.deleted_at || c.id === keepCustomerId).map((c) => ({ id: c.id, name: c.name, isVip: c.is_vip })),
  }
}

/** The tasks of one repair order, for its page (back office). */
export async function listTasksForRepairOrder(repairOrderId: string): Promise<TaskRow[]> {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("schedule_tasks").select("*").eq("repair_order_id", repairOrderId).is("deleted_at", null).order("task_date", { ascending: false }).limit(200)
  if (error) throw new Error(`Could not load the tasks: ${error.message}`)
  return toRows(data)
}

export type CalendarFilters = { employeeId?: string; position?: PositionFilter }

/** The people the Calendar's employee filter offers: every active mechanic and helper. Back office only. */
export async function getCalendarPeople() {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("employees").select("id, employee_no, first_name, last_name, employee_type, is_active").is("deleted_at", null).eq("account_type", "user").eq("is_active", true).order("employee_no").limit(MAX_EMPLOYEES)
  if (error) throw new Error(`Could not load the schedule: ${error.message}`)
  return data.map((e) => ({ id: e.id, employeeNo: e.employee_no, name: fullName(e) }))
}

/**
 * Tasks between two dates (inclusive) for the calendar, loaded for the period on screen only (the calendar asks again when you
 * move to another period), so a busy shop never hits the row limit just by having a long history. Back office only.
 */
export async function getCalendarTasks(from: string, to: string, filters: CalendarFilters = {}) {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const positionIds = filters.position ? await idsWithPosition(filters.position) : null
  const data = await readPages(() => {
    let query = supabase.from("schedule_tasks").select("*").is("deleted_at", null).gte("task_date", from).lte("task_date", to).order("task_date").order("start_time", { nullsFirst: true }).order("id")
    if (filters.employeeId) query = query.eq("employee_id", filters.employeeId)
    if (positionIds) query = query.in("employee_id", positionIds.length ? positionIds : [NO_ONE])
    return query
  })
  const tasks = await withCustomers(data, await toRows(data))
  return { tasks, truncated: tasks.length >= MAX_TASKS }
}

/**
 * Every task on one day, by start time, for the Dashboard's "Today's schedule". The database decides what the caller may see: back office
 * everything, Staff only their own tasks.
 */
export async function getTasksOn(date: string): Promise<TaskRow[]> {
  await requireRole(rolesFor("scheduler.view"))
  const supabase = await createClient()
  const data = await readPages(() =>
    supabase.from("schedule_tasks").select("*").is("deleted_at", null).eq("task_date", date).order("start_time", { nullsFirst: true }).order("id")
  )
  return (await toRows(data)).sort(byTime)
}

/** How many tasks of a repair order are still pending. They stop the order from being completed. Back office only, like the Scheduled tasks section. */
export async function countPendingTasks(repairOrderId: string): Promise<number> {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const { count, error } = await supabase
    .from("schedule_tasks").select("id", { count: "exact", head: true }).eq("repair_order_id", repairOrderId).eq("status", "pending").is("deleted_at", null)
  if (error) throw new Error(`Could not load the tasks: ${error.message}`)
  return count ?? 0
}

export type AvailablePerson = { id: string; employeeNo: string; name: string; position: string }
export type Availability = { date: string; available: AvailablePerson[]; busy: (AvailablePerson & { tasks: number })[] }

const POSITION_LABELS: Record<string, string> = { mechanic: "Mechanic", senior_mechanic: "Senior mechanic", helper: "Helper" }

/**
 * Who is open for scheduling on a day: every active mechanic and helper (real people, never system accounts) with no task that day
 * is available; the others are listed with how many tasks they already have (cancelled tasks do not count). Back office only,
 * because Staff cannot see other people's tasks, so they could not know who is busy.
 */
export async function getAvailability(date: string): Promise<Availability> {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const [people, tasks] = await Promise.all([
    supabase
      .from("employees").select("id, employee_no, first_name, last_name, field_position")
      .eq("employee_type", "field").eq("account_type", "user").eq("is_active", true).is("deleted_at", null)
      .order("employee_no").limit(MAX_EMPLOYEES),
    readPages(() => supabase.from("schedule_tasks").select("*").eq("task_date", date).neq("status", "cancelled").is("deleted_at", null).order("id")),
  ])
  if (people.error) throw new Error(`Could not load who is available: ${people.error.message}`)

  const count = new Map<string, number>()
  for (const t of tasks) count.set(t.employee_id, (count.get(t.employee_id) ?? 0) + 1)
  const all = people.data.map((e) => ({
    id: e.id, employeeNo: e.employee_no, name: fullName(e), position: POSITION_LABELS[e.field_position ?? ""] ?? "Mechanic",
  }))
  return {
    date,
    available: all.filter((e) => !count.has(e.id)),
    busy: all.filter((e) => count.has(e.id)).map((e) => ({ ...e, tasks: count.get(e.id)! })),
  }
}

/**
 * The people who already have a task on a day (cancelled tasks do not count), for the Add task window: only the others are offered.
 * Back office only, like the availability panel.
 */
export async function getBusyEmployeeIds(date: string): Promise<string[]> {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const tasks = await readPages(() => supabase.from("schedule_tasks").select("*").eq("task_date", date).neq("status", "cancelled").is("deleted_at", null).order("id"))
  return [...new Set(tasks.map((t) => t.employee_id))]
}

export type OrderMechanic = { id: string; employeeNo: string; name: string; position: string; tasks: number }

/**
 * The mechanics and helpers who have a task on a repair order (cancelled tasks do not count), with how many tasks each has.
 * That is who "is assigned" to the order, since people are added to an order by scheduling a task on it. Back office only.
 */
export async function getOrderMechanics(repairOrderId: string): Promise<OrderMechanic[]> {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const tasks = await readPages(() =>
    supabase.from("schedule_tasks").select("*").eq("repair_order_id", repairOrderId).neq("status", "cancelled").is("deleted_at", null).order("id"))
  if (tasks.length === 0) return []
  const count = new Map<string, number>()
  for (const t of tasks) count.set(t.employee_id, (count.get(t.employee_id) ?? 0) + 1)
  const people = await inChunks([...count.keys()], (chunk) =>
    supabase.from("employees").select("id, employee_no, first_name, last_name, employee_type, field_position").in("id", chunk))
  return people
    .map((e) => ({
      id: e.id, employeeNo: e.employee_no, name: fullName(e), tasks: count.get(e.id) ?? 0,
      position: e.employee_type === "office" ? "Office" : POSITION_LABELS[e.field_position ?? ""] ?? "Mechanic",
    }))
    .sort((a, b) => a.employeeNo.localeCompare(b.employeeNo))
}
