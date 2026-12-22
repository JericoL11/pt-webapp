import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"
import { LIST_MAX_ROWS } from "@/lib/search-params"
import { hhmm, weekDays } from "./week"

type Workflow = Database["public"]["Enums"]["workflow_status"]

const MAX_TASKS = 2000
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
}

export type BoardEmployee = { id: string; employeeNo: string; name: string; position: string | null }

export type BoardFilters = { week: string; employeeId?: string; status?: Workflow }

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
async function toRows(tasks: DbTask[], names?: Map<string, string>): Promise<TaskRow[]> {
  const supabase = await createClient()
  const roIds = [...new Set(tasks.map((t) => t.repair_order_id).filter((id): id is string => Boolean(id)))]
  const employeeIds = [...new Set(tasks.map((t) => t.employee_id))].filter((id) => !names?.has(id))
  const [orders, people] = await Promise.all([
    inChunks(roIds, (chunk) => supabase.from("repair_orders").select("id, ro_no").in("id", chunk)),
    inChunks(employeeIds, (chunk) => supabase.from("employees").select("id, first_name, last_name").in("id", chunk)),
  ])
  const roNo = new Map(orders.map((o) => [o.id, o.ro_no]))
  const name = new Map([...(names ?? []), ...people.map((p) => [p.id, fullName(p)] as const)])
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
  }))
}

const byTime = (a: TaskRow, b: TaskRow) => (a.startTime ?? "").localeCompare(b.startTime ?? "") || a.title.localeCompare(b.title)

/**
 * One week of tasks for the board. Back office sees everyone's tasks and a row for each employee; Staff see only the tasks assigned
 * to them (the database decides that, so it holds even if this code is wrong).
 */
export async function getBoard(filters: BoardFilters) {
  const user = await requireRole(rolesFor("scheduler.view"))
  const canAssign = can(user.role, "scheduler.assign")
  const supabase = await createClient()
  const days = weekDays(filters.week)

  let query = supabase
    .from("schedule_tasks")
    .select("*")
    .is("deleted_at", null)
    .gte("task_date", days[0])
    .lte("task_date", days[6])
    .order("task_date")
    .order("start_time", { nullsFirst: true })
    .limit(MAX_TASKS)
  if (filters.status) query = query.eq("status", filters.status)
  if (canAssign && filters.employeeId) query = query.eq("employee_id", filters.employeeId)
  const { data, error } = await query
  if (error) throw new Error(`Could not load the schedule: ${error.message}`)

  const tasks = (await toRows(data, new Map([[user.employeeId, user.name]]))).sort((a, b) => a.taskDate.localeCompare(b.taskDate) || byTime(a, b))

  // Rows for the board: every active mechanic and helper, plus anyone else who has a task this week.
  let rows: { employee: BoardEmployee; byDay: Record<string, TaskRow[]> }[] = []
  let people: BoardEmployee[] = []
  if (canAssign) {
    const { data: employees, error: employeesError } = await supabase
      .from("employees")
      .select("id, employee_no, first_name, last_name, employee_type, field_position, is_active")
      .is("deleted_at", null)
      .order("employee_no")
      .limit(MAX_EMPLOYEES)
    if (employeesError) throw new Error(`Could not load the schedule: ${employeesError.message}`)

    const withTasks = new Set(tasks.map((t) => t.employeeId))
    const asPerson = (e: (typeof employees)[number]): BoardEmployee => ({ id: e.id, employeeNo: e.employee_no, name: fullName(e), position: e.field_position })
    people = employees.filter((e) => e.is_active).map(asPerson)
    const shown = employees.filter((e) => (e.employee_type === "field" && e.is_active) || withTasks.has(e.id)).filter((e) => !filters.employeeId || e.id === filters.employeeId)
    rows = shown.map((e) => {
      const byDay: Record<string, TaskRow[]> = Object.fromEntries(days.map((d) => [d, []]))
      for (const t of tasks) if (t.employeeId === e.id) byDay[t.taskDate]?.push(t)
      return { employee: asPerson(e), byDay }
    })
  }

  return { days, tasks, rows, people, canAssign, myEmployeeId: user.employeeId, truncated: tasks.length >= MAX_TASKS }
}

export type TaskDetails = TaskRow & {
  notes: string | null
  customerName: string | null
  employeeNo: string | null
  createdAt: string
}

/** One task for its page. Staff can open only their own (RLS). */
export async function getTask(id: string): Promise<TaskDetails | null> {
  await requireRole(rolesFor("scheduler.view"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("schedule_tasks").select("*").eq("id", id).is("deleted_at", null).maybeSingle()
  if (error) throw new Error(`Could not load the task: ${error.message}`)
  if (!data) return null

  const [[row], employee, order] = await Promise.all([
    toRows([data]),
    supabase.from("employees").select("employee_no").eq("id", data.employee_id).maybeSingle(),
    data.repair_order_id ? supabase.from("repair_orders").select("customer_id").eq("id", data.repair_order_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ])
  const customer = order.data ? await supabase.from("customers").select("name").eq("id", order.data.customer_id).maybeSingle() : { data: null }
  return { ...row, notes: data.notes, customerName: customer.data?.name ?? null, employeeNo: employee.data?.employee_no ?? null, createdAt: data.created_at }
}

export type FormOptions = {
  employees: { id: string; employeeNo: string; name: string; detail: string }[]
  repairOrders: { id: string; roNo: string; customerName: string }[]
}

/** The choices on the task form: active employees and the repair orders still open (plus the one this task already has). */
export async function getFormOptions(keepRepairOrderId?: string | null): Promise<FormOptions> {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const [employees, orders] = await Promise.all([
    supabase
      .from("employees")
      .select("id, employee_no, first_name, last_name, employee_type, field_position")
      .is("deleted_at", null)
      .eq("is_active", true)
      .order("employee_no")
      .limit(MAX_EMPLOYEES),
    supabase.from("repair_orders").select("id, ro_no, customer_id, status").is("deleted_at", null).order("ro_no", { ascending: false }).limit(LIST_MAX_ROWS),
  ])
  if (employees.error) throw new Error(`Could not load the form: ${employees.error.message}`)
  if (orders.error) throw new Error(`Could not load the form: ${orders.error.message}`)

  const open = orders.data.filter((o) => o.status === "pending" || o.id === keepRepairOrderId)
  const customerIds = [...new Set(open.map((o) => o.customer_id))]
  const customers = await inChunks(customerIds, (chunk) => supabase.from("customers").select("id, name").in("id", chunk))
  const customerName = new Map(customers.map((c) => [c.id, c.name]))

  const kind = (e: (typeof employees.data)[number]) => (e.employee_type === "office" ? "Office" : e.field_position === "helper" ? "Helper" : "Mechanic")
  return {
    employees: employees.data.map((e) => ({ id: e.id, employeeNo: e.employee_no, name: fullName(e), detail: `${e.employee_no} · ${kind(e)}` })),
    repairOrders: open.map((o) => ({ id: o.id, roNo: o.ro_no, customerName: customerName.get(o.customer_id) ?? "—" })),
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

/** Tasks between two dates (inclusive) for the calendar views, plus the people shown as rows. Back office only. */
export async function getCalendarTasks(from: string, to: string) {
  await requireRole(rolesFor("scheduler.assign"))
  const supabase = await createClient()
  const [tasksResult, employeesResult] = await Promise.all([
    supabase.from("schedule_tasks").select("*").is("deleted_at", null).gte("task_date", from).lte("task_date", to).order("task_date").limit(MAX_TASKS),
    supabase.from("employees").select("id, employee_no, first_name, last_name, employee_type, is_active").is("deleted_at", null).order("employee_no").limit(MAX_EMPLOYEES),
  ])
  if (tasksResult.error) throw new Error(`Could not load the schedule: ${tasksResult.error.message}`)
  if (employeesResult.error) throw new Error(`Could not load the schedule: ${employeesResult.error.message}`)
  const tasks = await toRows(tasksResult.data)
  const withTasks = new Set(tasks.map((t) => t.employeeId))
  const people = employeesResult.data
    .filter((e) => (e.employee_type === "field" && e.is_active) || withTasks.has(e.id))
    .map((e) => ({ id: e.id, employeeNo: e.employee_no, name: fullName(e) }))
  return { tasks, people, truncated: tasks.length >= MAX_TASKS }
}
