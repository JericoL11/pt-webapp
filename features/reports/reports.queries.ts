import "server-only"
import { rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"
import { CATEGORY_LABELS, type ExpenseCategory } from "@/features/expenses/expenses.schema"
import { agingBucket, periodMonths, type AgingBucket, type ReportPeriod } from "./reports.schema"

type PaymentStatus = Database["public"]["Enums"]["payment_status"]
type Workflow = Database["public"]["Enums"]["workflow_status"]

/** The database API returns at most 1000 rows a request, so a long report reads page by page. */
const PAGE = 1000
/** Most rows one report reads; more than this in a period needs a narrower period. */
const MAX_ROWS = 10000

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>
async function readAll<T>(what: string, build: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1)
    if (error) throw new Error(`Could not load ${what}: ${error.message}`)
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE) break
  }
  return rows
}

const num = (v: number | null | undefined) => v ?? 0

// ---------------------------------------------------------------------------------------------------------------------
// Monthly P&L
// ---------------------------------------------------------------------------------------------------------------------

export type MonthlyPnlRow = {
  /** First day of the month, "2026-03-01". */
  month: string
  roCount: number
  totalQuotation: number
  mechanicOvertime: number
  actualExpense: number
  profit: number
  overheadExpense: number
  netProfit: number
}

/** One row per month with completed repair orders or overhead, oldest first. The views return nothing for Staff. */
export async function getMonthlyPnl(period: ReportPeriod): Promise<MonthlyPnlRow[]> {
  await requireRole(rolesFor("reports.view"))
  const supabase = await createClient()
  const { fromDate, toDate } = periodMonths(period)
  const { data, error } = await supabase
    .from("v_monthly_pnl")
    .select("month, ro_count, total_quotation, mechanic_overtime, actual_expense, profit, overhead_expense, net_profit")
    .gte("month", fromDate)
    .lte("month", toDate)
    .order("month")
  if (error) throw new Error(`Could not load the monthly report: ${error.message}`)
  return data.flatMap((r) =>
    r.month
      ? [{
          month: r.month,
          roCount: num(r.ro_count),
          totalQuotation: num(r.total_quotation),
          mechanicOvertime: num(r.mechanic_overtime),
          actualExpense: num(r.actual_expense),
          profit: num(r.profit),
          overheadExpense: num(r.overhead_expense),
          netProfit: num(r.net_profit),
        }]
      : []
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Collectibles
// ---------------------------------------------------------------------------------------------------------------------

export type CollectibleRow = {
  repairOrderId: string
  roNo: string
  /** The repair order's date, "2026-03-01". */
  roDate: string
  customerName: string
  isVip: boolean
  totalQuotation: number
  amountPaid: number
  balance: number
  paymentStatus: PaymentStatus
  daysOutstanding: number
  aging: AgingBucket
}

/**
 * Completed orders that still have a balance, oldest first. Not limited to the period: money owed is owed whenever the order
 * was done. The page and the export both show it as of today.
 */
export async function getCollectibles(): Promise<CollectibleRow[]> {
  await requireRole(rolesFor("reports.view"))
  const supabase = await createClient()
  const rows = await readAll("the collectibles", (from, to) =>
    supabase
      .from("v_collectibles")
      .select("repair_order_id, ro_no, ro_date, customer_id, customer_name, total_quotation, amount_paid, balance, payment_status, days_outstanding")
      .order("ro_date")
      .order("ro_no")
      .range(from, to)
  )
  const customerIds = [...new Set(rows.map((r) => r.customer_id).filter((v): v is string => v !== null))]
  const vip = new Set<string>()
  for (let i = 0; i < customerIds.length; i += 200) {
    const { data, error } = await supabase.from("customers").select("id").eq("is_vip", true).in("id", customerIds.slice(i, i + 200))
    if (error) throw new Error(`Could not load the collectibles: ${error.message}`)
    data.forEach((c) => vip.add(c.id))
  }
  return rows.flatMap((r) =>
    r.repair_order_id && r.ro_no && r.ro_date && r.payment_status
      ? [{
          repairOrderId: r.repair_order_id,
          roNo: r.ro_no,
          roDate: r.ro_date,
          customerName: r.customer_name ?? "—",
          isVip: r.customer_id ? vip.has(r.customer_id) : false,
          totalQuotation: num(r.total_quotation),
          amountPaid: num(r.amount_paid),
          balance: num(r.balance),
          paymentStatus: r.payment_status,
          daysOutstanding: num(r.days_outstanding),
          aging: agingBucket(num(r.days_outstanding)),
        }]
      : []
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Per mechanic, per customer, warranty
// ---------------------------------------------------------------------------------------------------------------------

export type MechanicJobsRow = {
  employeeId: string
  employeeNo: string
  name: string
  position: string | null
  /** Completed orders the person worked on in the period. */
  jobs: number
  /** Completed tasks of theirs on those orders. */
  tasks: number
  /** Their share of those orders' quotations (an order is split equally between the people who worked on it). */
  revenue: number
}

/** Jobs and revenue per mechanic or helper over the period, best first. Built from completed tasks on completed orders. */
export async function getMechanicJobs(period: ReportPeriod): Promise<MechanicJobsRow[]> {
  await requireRole(rolesFor("reports.view"))
  const supabase = await createClient()
  const { fromDate, toDate } = periodMonths(period)
  const rows = await readAll("the mechanic report", (from, to) =>
    supabase
      .from("v_mechanic_jobs")
      .select("employee_id, employee_no, mechanic_name, field_position, jobs, tasks, revenue, month")
      .gte("month", fromDate)
      .lte("month", toDate)
      .order("month")
      .order("employee_id")
      .range(from, to)
  )
  const byPerson = new Map<string, MechanicJobsRow>()
  for (const r of rows) {
    if (!r.employee_id) continue
    const row = byPerson.get(r.employee_id) ?? {
      employeeId: r.employee_id, employeeNo: r.employee_no ?? "", name: r.mechanic_name ?? "—", position: r.field_position, jobs: 0, tasks: 0, revenue: 0,
    }
    row.jobs += num(r.jobs)
    row.tasks += num(r.tasks)
    row.revenue += num(r.revenue)
    byPerson.set(r.employee_id, row)
  }
  return [...byPerson.values()].sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name))
}

export type CustomerRevenueRow = {
  customerId: string
  name: string
  isVip: boolean
  roCount: number
  totalQuotation: number
  profit: number
  amountPaid: number
  balance: number
}

/** Revenue and profit per customer over every completed order (not limited to the period), biggest first. */
export async function getCustomerRevenue(): Promise<CustomerRevenueRow[]> {
  await requireRole(rolesFor("reports.view"))
  const supabase = await createClient()
  const rows = await readAll("the customer report", (from, to) =>
    supabase
      .from("v_customer_revenue")
      .select("customer_id, customer_name, is_vip, ro_count, total_quotation, profit, amount_paid, balance")
      .order("total_quotation", { ascending: false })
      .order("customer_id")
      .range(from, to)
  )
  return rows.flatMap((r) =>
    r.customer_id
      ? [{
          customerId: r.customer_id,
          name: r.customer_name ?? "—",
          isVip: r.is_vip ?? false,
          roCount: num(r.ro_count),
          totalQuotation: num(r.total_quotation),
          profit: num(r.profit),
          amountPaid: num(r.amount_paid),
          balance: num(r.balance),
        }]
      : []
  )
}

export type WarrantyRow = {
  month: string
  warrantyJobs: number
  nonWarrantyJobs: number
  warrantyQuotation: number
  nonWarrantyQuotation: number
}

export async function getWarrantySummary(period: ReportPeriod): Promise<WarrantyRow[]> {
  await requireRole(rolesFor("reports.view"))
  const supabase = await createClient()
  const { fromDate, toDate } = periodMonths(period)
  const { data, error } = await supabase
    .from("v_warranty_summary")
    .select("month, warranty_jobs, non_warranty_jobs, warranty_quotation, non_warranty_quotation")
    .gte("month", fromDate)
    .lte("month", toDate)
    .order("month")
  if (error) throw new Error(`Could not load the warranty report: ${error.message}`)
  return data.flatMap((r) =>
    r.month
      ? [{
          month: r.month,
          warrantyJobs: num(r.warranty_jobs),
          nonWarrantyJobs: num(r.non_warranty_jobs),
          warrantyQuotation: num(r.warranty_quotation),
          nonWarrantyQuotation: num(r.non_warranty_quotation),
        }]
      : []
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Expenses (for the Expenses sheet and the "by category" block)
// ---------------------------------------------------------------------------------------------------------------------

export type ReportExpenseRow = {
  id: string
  expenseDate: string
  /** The repair order's number; null for shop overhead. */
  roNo: string | null
  category: ExpenseCategory
  categoryLabel: string
  description: string | null
  amount: number
  status: Workflow
}

/** Every expense dated in the period (any status, so cancelled ones show crossed out in the sheet), oldest first. */
export async function listReportExpenses(period: ReportPeriod): Promise<ReportExpenseRow[]> {
  await requireRole(rolesFor("reports.view"))
  const supabase = await createClient()
  const { fromDate, toDate } = periodMonths(period)
  const rows = await readAll("the expenses", (from, to) =>
    supabase
      .from("expenses")
      .select("id, expense_date, category, description, amount, status, repair_order_id")
      .is("deleted_at", null)
      .gte("expense_date", fromDate)
      .lt("expense_date", nextMonth(toDate))
      .order("expense_date")
      .order("id")
      .range(from, to)
  )
  const roIds = [...new Set(rows.map((r) => r.repair_order_id).filter((v): v is string => v !== null))]
  const roNo = new Map<string, string>()
  for (let i = 0; i < roIds.length; i += 200) {
    const { data, error } = await supabase.from("repair_orders").select("id, ro_no").in("id", roIds.slice(i, i + 200))
    if (error) throw new Error(`Could not load the expenses: ${error.message}`)
    data.forEach((o) => roNo.set(o.id, o.ro_no))
  }
  return rows.map((r) => ({
    id: r.id,
    expenseDate: r.expense_date,
    roNo: r.repair_order_id ? (roNo.get(r.repair_order_id) ?? null) : null,
    category: r.category,
    categoryLabel: CATEGORY_LABELS[r.category],
    description: r.description,
    amount: num(r.amount),
    status: r.status,
  }))
}

export type ExpenseCategoryRow = { category: ExpenseCategory; label: string; count: number; total: number }

/** Completed expenses of the period added up per category (the same rule the profit uses), biggest first. */
export function totalsByCategory(expenses: ReportExpenseRow[]): ExpenseCategoryRow[] {
  const byCategory = new Map<ExpenseCategory, ExpenseCategoryRow>()
  for (const e of expenses) {
    if (e.status !== "completed") continue
    const row = byCategory.get(e.category) ?? { category: e.category, label: e.categoryLabel, count: 0, total: 0 }
    row.count += 1
    row.total += e.amount
    byCategory.set(e.category, row)
  }
  return [...byCategory.values()].sort((a, b) => b.total - a.total)
}

// ---------------------------------------------------------------------------------------------------------------------
// Repair orders (for the Repair orders sheet)
// ---------------------------------------------------------------------------------------------------------------------

export type ReportRepairOrderRow = {
  id: string
  roNo: string
  roDate: string
  customerName: string
  isVip: boolean
  unitType: string | null
  /** The plate number, or the chassis or serial number when the unit has no plate. */
  plateNo: string | null
  /** Mechanics and helpers who completed a task on the order, by name. */
  mechanics: string[]
  isWarranty: boolean
  vat: number
  partsCharge: number
  laborCharge: number
  mobilization: number
  miscellaneous: number
  discount: number
  mechanicOvertime: number
  actualExpense: number
  amountPaid: number
  paymentStatus: PaymentStatus
  status: Workflow
  /** The date of the latest payment, "2026-03-01"; null when nothing has been paid. */
  lastPaymentDate: string | null
}

/** Every repair order dated in the period (any status), oldest first, with money from the totals view. */
export async function listReportRepairOrders(period: ReportPeriod): Promise<ReportRepairOrderRow[]> {
  await requireRole(rolesFor("reports.view"))
  const supabase = await createClient()
  const { fromDate, toDate } = periodMonths(period)
  const orders = await readAll("the repair orders", (from, to) =>
    supabase
      .from("repair_orders")
      .select("id, ro_no, ro_date, customer_id, vehicle_id, is_warranty, labor_charge, parts_charge, mobilization, miscellaneous, discount_amount, vat_amount, payment_status, status")
      .is("deleted_at", null)
      .gte("ro_date", fromDate)
      .lt("ro_date", nextMonth(toDate))
      .order("ro_date")
      .order("ro_no")
      .range(from, to)
  )
  const ids = orders.map((o) => o.id)
  const customerIds = [...new Set(orders.map((o) => o.customer_id))]
  const vehicleIds = [...new Set(orders.map((o) => o.vehicle_id).filter((v): v is string => v !== null))]

  const [customers, vehicles, totals, tasks, payments] = await Promise.all([
    inChunks(customerIds, (c) => supabase.from("customers").select("id, name, is_vip").in("id", c)),
    inChunks(vehicleIds, (c) => supabase.from("vehicles").select("id, vehicle_types(name), plate_no, chassis_no, serial_no").in("id", c)),
    inChunks(ids, (c) => supabase.from("v_repair_order_totals").select("repair_order_id, mechanic_overtime, actual_expense, amount_paid").in("repair_order_id", c)),
    inChunks(ids, (c) => supabase.from("schedule_tasks").select("repair_order_id, employee_id").eq("status", "completed").is("deleted_at", null).in("repair_order_id", c)),
    inChunks(ids, (c) => supabase.from("payments").select("repair_order_id, paid_on").is("deleted_at", null).in("repair_order_id", c)),
  ])
  const lastPaid = new Map<string, string>()
  for (const p of payments) if (!lastPaid.get(p.repair_order_id) || p.paid_on > (lastPaid.get(p.repair_order_id) as string)) lastPaid.set(p.repair_order_id, p.paid_on)
  const employeeIds = [...new Set(tasks.map((t) => t.employee_id))]
  const employees = await inChunks(employeeIds, (c) => supabase.from("employees").select("id, first_name, last_name, employee_type").in("id", c))
  const personName = new Map(employees.filter((e) => e.employee_type === "field").map((e) => [e.id, `${e.first_name} ${e.last_name}`.trim()]))

  const customer = new Map(customers.map((c) => [c.id, c]))
  const vehicle = new Map(vehicles.map((v) => [v.id, v]))
  const total = new Map(totals.flatMap((t) => (t.repair_order_id ? [[t.repair_order_id, t] as const] : [])))
  const mechanicsOf = new Map<string, Set<string>>()
  for (const t of tasks) {
    const name = personName.get(t.employee_id)
    if (!t.repair_order_id || !name) continue
    mechanicsOf.set(t.repair_order_id, (mechanicsOf.get(t.repair_order_id) ?? new Set()).add(name))
  }

  return orders.map((o) => ({
    id: o.id,
    roNo: o.ro_no,
    roDate: o.ro_date,
    customerName: customer.get(o.customer_id)?.name ?? "—",
    isVip: customer.get(o.customer_id)?.is_vip ?? false,
    unitType: o.vehicle_id ? (vehicle.get(o.vehicle_id)?.vehicle_types?.name ?? null) : null,
    plateNo: o.vehicle_id ? unitNumber(vehicle.get(o.vehicle_id)) : null,
    mechanics: [...(mechanicsOf.get(o.id) ?? [])].sort(),
    isWarranty: o.is_warranty,
    vat: num(o.vat_amount),
      partsCharge: num(o.parts_charge),
      laborCharge: Math.round((num(o.labor_charge) - num(o.parts_charge)) * 100) / 100,
    mobilization: num(o.mobilization),
    miscellaneous: num(o.miscellaneous),
    discount: num(o.discount_amount),
    mechanicOvertime: num(total.get(o.id)?.mechanic_overtime),
    actualExpense: num(total.get(o.id)?.actual_expense),
    amountPaid: num(total.get(o.id)?.amount_paid),
    paymentStatus: o.payment_status,
    status: o.status,
    lastPaymentDate: lastPaid.get(o.id) ?? null,
  }))
}

// ---------------------------------------------------------------------------------------------------------------------

/** The number that identifies a unit on paper: plate, else chassis, else serial. */
function unitNumber(v: { plate_no: string | null; chassis_no: string | null; serial_no: string | null } | undefined): string | null {
  return v ? (v.plate_no ?? v.chassis_no ?? v.serial_no ?? null) : null
}

/** The first day of the month after "2026-03-01", for an exclusive upper bound on a date column. */
function nextMonth(firstOfMonth: string): string {
  const [y, m] = firstOfMonth.split("-").map(Number)
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`
}

/** Runs a lookup for a long list of ids in chunks, so the request address never gets too long. */
async function inChunks<T>(ids: string[], run: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await run(ids.slice(i, i + 150))
    if (error) throw new Error(`Could not load the report: ${error.message}`)
    out.push(...(data ?? []))
  }
  return out
}
