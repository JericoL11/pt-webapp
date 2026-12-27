import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import type { Database } from "@/lib/supabase/database.types"
import { createClient } from "@/lib/supabase/server"
import { countBy, LIST_MAX_ROWS, LIST_PAGE_SIZE, type ListParams, listParams, searchWords } from "@/lib/search-params"
import type { DailyShare, DayShare } from "./daily-rate"
import { CATEGORY_LABELS, type ExpenseCategory } from "./expenses.schema"

type Workflow = Database["public"]["Enums"]["workflow_status"]

const MAX_ROWS = LIST_MAX_ROWS
const BUCKET = "expense-attachments"
/** A signed link to a receipt works for this long, then the page asks for a new one. */
const SIGNED_URL_SECONDS = 60 * 60

export type ExpenseRow = {
  id: string
  expenseDate: string
  /** When the record was added (a database timestamp). */
  createdAt: string
  category: ExpenseCategory
  description: string | null
  amount: number
  status: Workflow
  repairOrderId: string | null
  /** The repair order's number; null for shop overhead. */
  roNo: string | null
  /** Overtime only: whose it is (filled by the paged list). */
  mechanicName?: string | null
  /** Who entered it. Shown to back office only (Staff see their own expenses). */
  enteredBy: string | null
}

export type ExpenseFilters = { q?: string; status?: Workflow; category?: ExpenseCategory; limit?: number }

/** Expenses for the list page, newest first. RLS decides what each role sees: Staff only their own. */
export async function listExpenses(filters: ExpenseFilters) {
  const user = await requireRole(rolesFor("expenses.view"))
  const supabase = await createClient()

  let query = supabase
    .from("expenses")
    .select("id, expense_date, category, description, amount, status, repair_order_id, created_by, created_at")
    .is("deleted_at", null)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(MAX_ROWS)
  if (filters.category) query = query.eq("category", filters.category)
  const expenses = await query
  if (expenses.error) throw new Error(`Could not load expenses: ${expenses.error.message}`)

  const roIds = [...new Set(expenses.data.map((e) => e.repair_order_id).filter((v): v is string => v !== null))]
  const userIds = [...new Set(expenses.data.map((e) => e.created_by).filter((v): v is string => v !== null))]
  const [orders, names] = await Promise.all([
    roIds.length ? supabase.from("repair_orders").select("id, ro_no").in("id", roIds) : Promise.resolve({ data: [], error: null }),
    userIds.length && can(user.role, "expenses.complete")
      ? supabase.from("v_user_names").select("id, full_name").in("id", userIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (orders.error) throw new Error(`Could not load expenses: ${orders.error.message}`)
  if (names.error) throw new Error(`Could not load expenses: ${names.error.message}`)
  const roNo = new Map(orders.data.map((o) => [o.id, o.ro_no]))
  const enteredBy = new Map(names.data.map((n) => [n.id, n.full_name]))

  let rows = expenses.data.map((e) => ({
    row: {
      id: e.id,
      expenseDate: e.expense_date,
      createdAt: e.created_at,
      category: e.category,
      description: e.description,
      amount: e.amount,
      status: e.status,
      repairOrderId: e.repair_order_id,
      roNo: e.repair_order_id ? (roNo.get(e.repair_order_id) ?? null) : null,
      enteredBy: e.created_by ? (enteredBy.get(e.created_by) ?? null) : null,
    } satisfies ExpenseRow,
    haystack: [e.description, CATEGORY_LABELS[e.category], e.repair_order_id ? roNo.get(e.repair_order_id) : "Overhead", e.created_by ? enteredBy.get(e.created_by) : null],
  }))

  const q = filters.q?.trim().toLowerCase()
  if (q) rows = rows.filter((r) => r.haystack.some((v) => v?.toLowerCase().includes(q)))
  // The status cards count the rows that match everything except the status filter (see StatusCards).
  const counts = countBy(rows.map((r) => r.row.status))
  if (filters.status) rows = rows.filter((r) => r.row.status === filters.status)

  // Only completed expenses count toward profit, so the total shown is the completed ones among the matches.
  const completedTotal = rows.reduce((sum, r) => sum + (r.row.status === "completed" ? r.row.amount : 0), 0)

  return {
    counts,
    rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE).map((r) => r.row),
    total: rows.length,
    completedTotal: Math.round(completedTotal * 100) / 100,
    canAdd: can(user.role, "expenses.create"),
    showEnteredBy: can(user.role, "expenses.complete"),
  }
}

const STATUSES = ["pending", "completed", "cancelled"] as const satisfies readonly Workflow[]

/** The list's sortable columns: the id in the URL (`?sort=`) and the column of `v_expense_list` it sorts by. */
const SORT_COLUMNS = { date: "expense_date", expense: "category_label", repairOrder: "ro_no", enteredBy: "entered_by", status: "status", amount: "amount", created: "created_at" } as const

/** Reads the Expenses list's place from the page's search params. */
export const expenseListParams = (sp: Record<string, string | string[] | undefined>) =>
  listParams(sp, { cards: STATUSES, sortable: Object.keys(SORT_COLUMNS) })

/**
 * One page of the Expenses list, newest first unless a column is sorted. Search and the status card are applied in the database
 * (`v_expense_list.search_text`); RLS decides what each role sees (Staff only their own). Also returns the matching total and the
 * count per status for the cards. "Entered by" is filled for back office only.
 */
export async function pageExpenses(p: ListParams) {
  const user = await requireRole(rolesFor("expenses.view"))
  const supabase = await createClient()
  const showEnteredBy = can(user.role, "expenses.complete")
  const words = searchWords(p.q)
  const sort = p.sort === "enteredBy" && !showEnteredBy ? undefined : p.sort

  const searched = <Q extends { ilike: (column: string, pattern: string) => Q }>(query: Q) => words.reduce((q, w) => q.ilike("search_text", w), query)
  const countOf = (status?: Workflow) => {
    const q = searched(supabase.from("v_expense_list").select("id", { count: "exact", head: true }))
    return status ? q.eq("status", status) : q
  }

  const [counted, all, ...perStatus] = await Promise.all([
    p.card ? countOf(p.card as Workflow) : countOf(),
    words.length || p.card ? supabase.from("v_expense_list").select("id", { count: "exact", head: true }) : Promise.resolve(null),
    ...STATUSES.map((s) => countOf(s)),
  ])
  for (const r of [counted, all, ...perStatus]) if (r?.error) throw new Error(`Could not load expenses: ${r.error.message}`)
  const total = counted.count ?? 0
  const page = Math.min(p.page, Math.max(1, Math.ceil(total / p.size)))

  let query = searched(supabase.from("v_expense_list").select("id, expense_date, category, description, amount, status, repair_order_id, ro_no, entered_by, created_at, mechanic_name"))
  if (p.card) query = query.eq("status", p.card as Workflow)
  if (sort) query = query.order(SORT_COLUMNS[sort as keyof typeof SORT_COLUMNS], { ascending: !p.desc, nullsFirst: false })
  const expenses = await query.order("expense_date", { ascending: false }).order("created_at", { ascending: false }).range((page - 1) * p.size, page * p.size - 1)
  if (expenses.error) throw new Error(`Could not load expenses: ${expenses.error.message}`)

  const rows = expenses.data.map(
    (e): ExpenseRow => ({
      id: e.id ?? "",
      expenseDate: e.expense_date ?? "",
      createdAt: e.created_at ?? "",
      category: e.category ?? "other",
      description: e.description,
      amount: e.amount ?? 0,
      status: e.status ?? "pending",
      repairOrderId: e.repair_order_id,
      roNo: e.ro_no,
      mechanicName: e.mechanic_name,
      enteredBy: showEnteredBy ? e.entered_by : null,
    })
  )

  return {
    rows,
    paging: {
      ...p,
      sort,
      page,
      path: "/expenses",
      total,
      counts: Object.fromEntries(STATUSES.map((s, i) => [s, perStatus[i].count ?? 0])),
      any: (all ? all.count : counted.count) ? true : false,
    },
    canAdd: can(user.role, "expenses.create"),
    showEnteredBy,
  }
}

export type AttachmentRow = {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
  /** A signed link that works for about an hour; null if it could not be made. */
  url: string | null
  addedAt: string
}

export type ExpenseDetails = {
  id: string
  /** The status of the repair order it belongs to (null for overhead): a finished order locks its expenses, so they cannot be reopened. */
  roStatus: Workflow | null
  /** Its repair order still has a balance, so it cannot be completed yet. */
  awaitingPayment: boolean
  expenseDate: string
  /** When the record was added (a database timestamp). */
  createdAt: string
  category: ExpenseCategory
  description: string | null
  amount: number
  status: Workflow
  /** The optional note written when it was completed. */
  summaryNote: string | null
  repairOrderId: string | null
  roNo: string | null
  customerName: string | null
  enteredBy: string | null
  attachments: AttachmentRow[]
  /** Daily rate only: how it was worked out, and every share of that mechanic's day. Back office only. */
  dailyRate: (DailyShare & { shares: DayShare[] }) | null
  /** Overtime only: whose it is. */
  mechanicId: string | null
  mechanicName: string | null
  /** Hours and daily rate used; Admin and Service Admin only (pay), null for everyone else. */
  overtime: { hours: number; dailyRate: number } | null
}

/** One expense with its attachments, or null when it does not exist or the role may not see it (Staff: only their own). */
export async function getExpense(id: string): Promise<ExpenseDetails | null> {
  const user = await requireRole(rolesFor("expenses.view"))
  const supabase = await createClient()

  const { data: e, error } = await supabase
    .from("expenses")
    .select("id, expense_date, category, description, amount, status, summary_note, repair_order_id, created_by, mechanic_id, created_at")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle()
  if (error) throw new Error(`Could not load the expense: ${error.message}`)
  if (!e) return null

  const [order, creator, files] = await Promise.all([
    e.repair_order_id
      ? supabase.from("repair_orders").select("ro_no, customer_id, status, total_quotation, payments(amount)").is("payments.deleted_at", null).eq("id", e.repair_order_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    e.created_by ? supabase.from("v_user_names").select("full_name").eq("id", e.created_by).maybeSingle() : Promise.resolve({ data: null, error: null }),
    supabase
      .from("expense_attachments")
      .select("id, storage_path, file_name, content_type, size_bytes, created_at")
      .eq("expense_id", id)
      .is("deleted_at", null)
      .order("created_at"),
  ])
  for (const r of [order, creator, files]) {
    if (r.error) throw new Error(`Could not load the expense: ${r.error.message}`)
  }

  const customer = order.data
    ? await supabase.from("customers").select("name").eq("id", order.data.customer_id).maybeSingle()
    : { data: null, error: null }
  if (customer.error) throw new Error(`Could not load the expense: ${customer.error.message}`)

  const [mechanic, hours] = await Promise.all([
    e.mechanic_id ? supabase.from("employees").select("first_name, last_name").eq("id", e.mechanic_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    e.mechanic_id && can(user.role, "expenses.overtime")
      ? supabase.from("expense_overtime").select("hours, daily_rate").eq("expense_id", id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  for (const r of [mechanic, hours]) if (r.error) throw new Error(`Could not load the expense: ${r.error.message}`)

  let dailyRate: ExpenseDetails["dailyRate"] = null
  if (e.category === "daily_rate" && e.mechanic_id && can(user.role, "expenses.complete")) {
    const day = await supabase
      .from("expenses")
      .select("id, amount, status, repair_order_id, order:repair_orders(ro_no), share:expense_daily_rate(hours, day_hours, orders, daily_rate)")
      .eq("category", "daily_rate").eq("mechanic_id", e.mechanic_id).eq("expense_date", e.expense_date)
      .neq("status", "cancelled").is("deleted_at", null).order("created_at")
    if (day.error) throw new Error(`Could not load the expense: ${day.error.message}`)
    const own = day.data.find((x) => x.id === e.id)?.share
    if (own) {
      dailyRate = {
        hours: own.hours, dayHours: own.day_hours, orders: own.orders, rate: own.daily_rate, overhead: !e.repair_order_id,
        shares: day.data.map((x) => ({ id: x.id, repairOrderId: x.repair_order_id ?? "", roNo: x.order?.ro_no ?? "Shop overhead", overhead: !x.repair_order_id, hours: x.share?.hours ?? null, amount: x.amount, done: x.status === "completed" })),
      }
    }
  }

  const paths = (files.data ?? []).map((f) => f.storage_path)
  const signed = paths.length ? await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS) : { data: [], error: null }
  if (signed.error) console.error(`expense attachment links failed: ${signed.error.message}`)
  const urlByPath = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]))

  return {
    id: e.id,
    roStatus: order.data?.status ?? null,
    awaitingPayment: Boolean(order.data && order.data.status !== "cancelled" && (order.data.total_quotation ?? 0) > order.data.payments.reduce((sum, p) => sum + p.amount, 0) + 0.001),
    expenseDate: e.expense_date,
    createdAt: e.created_at,
    category: e.category,
    description: e.description,
    amount: e.amount,
    status: e.status,
    summaryNote: e.summary_note,
    repairOrderId: e.repair_order_id,
    roNo: order.data?.ro_no ?? null,
    customerName: customer.data?.name ?? null,
    enteredBy: creator.data?.full_name ?? null,
    mechanicId: e.mechanic_id,
    mechanicName: mechanic.data ? `${mechanic.data.first_name} ${mechanic.data.last_name}`.trim() : null,
    overtime: hours.data ? { hours: hours.data.hours, dailyRate: hours.data.daily_rate } : null,
    dailyRate,
    attachments: (files.data ?? []).map((f) => ({
      id: f.id,
      fileName: f.file_name,
      contentType: f.content_type,
      sizeBytes: f.size_bytes,
      url: urlByPath.get(f.storage_path) ?? null,
      addedAt: f.created_at,
    })),
  }
}

export type FormOptions = {
  repairOrders: { id: string; roNo: string; customerName: string }[]
  /** Mechanics and helpers for overtime, with today's daily rate (null when none). Null when the person may not enter overtime. */
  mechanics: { id: string; name: string; dailyRate: number | null }[] | null
}

/** The repair orders an expense can be tied to (not cancelled ones). Blank on the form means shop overhead. */
export async function getFormOptions(currentOrderId?: string | null): Promise<FormOptions> {
  const user = await requireRole(rolesFor("expenses.create"))
  const supabase = await createClient()
  const orders = await supabase
    .from("repair_orders")
    .select("id, ro_no, customer_id")
    .is("deleted_at", null)
    // Only an open order takes expenses; an expense being edited keeps the order it is already on.
    .or(currentOrderId ? `status.eq.pending,id.eq.${currentOrderId}` : "status.eq.pending")
    .order("ro_no", { ascending: false })
    .limit(MAX_ROWS)
  if (orders.error) throw new Error(`Could not load the form: ${orders.error.message}`)

  const customerIds = [...new Set(orders.data.map((o) => o.customer_id))]
  const customers = customerIds.length ? await supabase.from("customers").select("id, name").in("id", customerIds) : { data: [], error: null }
  if (customers.error) throw new Error(`Could not load the form: ${customers.error.message}`)
  const name = new Map(customers.data.map((c) => [c.id, c.name]))

  let mechanics: FormOptions["mechanics"] = null
  if (can(user.role, "expenses.overtime")) {
    const [people, rates] = await Promise.all([
      supabase.from("employees").select("id, first_name, last_name").eq("employee_type", "field").is("deleted_at", null).order("first_name").limit(MAX_ROWS),
      supabase.rpc("field_daily_rates"),
    ])
    if (people.error) throw new Error(`Could not load the form: ${people.error.message}`)
    if (rates.error) throw new Error(`Could not load the form: ${rates.error.message}`)
    const rate = new Map(rates.data.map((r) => [r.employee_id, r.daily_rate]))
    mechanics = people.data.map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`.trim(), dailyRate: rate.get(p.id) ?? null }))
  }

  return { repairOrders: orders.data.map((o) => ({ id: o.id, roNo: o.ro_no, customerName: name.get(o.customer_id) ?? "—" })), mechanics }
}

/** How many expenses of a repair order are still pending, and their total. */
export type PendingExpenses = { count: number; total: number }

export type RepairOrderExpenses = {
  rows: { id: string; expenseDate: string; category: ExpenseCategory; /** Overtime and daily rate: whose it is. */ mechanicName: string | null; /** Daily rate only: how it was worked out. */ daily: DailyShare | null; description: string | null; amount: number; status: Workflow; summaryNote: string | null }[]
  /** Completed expenses other than overtime. */
  completedTotal: number
  /** Completed overtime expenses, plus overtime typed on the order before it became an expense. */
  overtimeTotal: number
  /** Expenses still waiting to be completed: they are not in the profit yet. */
  pending: PendingExpenses
  /** Total quotation minus completed expenses, and minus overtime typed on the order before it became an expense (the database view; back office only). */
  profit: number | null
}

/** The expenses of one repair order, for its details page (back office only: they are costs). */
export async function listExpensesForRepairOrder(repairOrderId: string): Promise<RepairOrderExpenses> {
  await requireRole(rolesFor("expenses.complete"))
  const supabase = await createClient()
  const [expenses, totals] = await Promise.all([
    supabase
      .from("expenses")
      .select("id, expense_date, category, description, amount, status, summary_note, mechanic:employees!expenses_mechanic_id_fkey(first_name, last_name), share:expense_daily_rate(hours, day_hours, orders, daily_rate)")
      .eq("repair_order_id", repairOrderId)
      .is("deleted_at", null)
      .order("expense_date", { ascending: false })
      .limit(200),
    supabase.from("v_repair_order_totals").select("profit, mechanic_overtime").eq("repair_order_id", repairOrderId).maybeSingle(),
  ])
  if (expenses.error) throw new Error(`Could not load the expenses: ${expenses.error.message}`)
  if (totals.error) throw new Error(`Could not load the expenses: ${totals.error.message}`)
  // Pending first, then completed, then cancelled; the sort keeps the newest-first order inside each.
  const order: Record<Workflow, number> = { pending: 0, completed: 1, cancelled: 2 }
  const data = [...expenses.data].sort((x, y) => order[x.status] - order[y.status])

  const completedTotal = data.reduce((sum, e) => sum + (e.status === "completed" && e.category !== "overtime" ? e.amount : 0), 0)
  return {
    rows: data.map((e) => ({ daily: e.share ? { hours: e.share.hours, dayHours: e.share.day_hours, orders: e.share.orders, rate: e.share.daily_rate, overhead: false } : null, mechanicName: e.mechanic ? `${e.mechanic.first_name} ${e.mechanic.last_name}`.trim() : null, id: e.id, expenseDate: e.expense_date, category: e.category, description: e.description, amount: e.amount, status: e.status, summaryNote: e.summary_note })),
    completedTotal: Math.round(completedTotal * 100) / 100,
    overtimeTotal: totals.data?.mechanic_overtime ?? 0,
    pending: summarizePending(data),
    profit: totals.data?.profit ?? null,
  }
}

function summarizePending(rows: { status: Workflow; amount: number }[]): PendingExpenses {
  const pending = rows.filter((e) => e.status === "pending")
  return { count: pending.length, total: Math.round(pending.reduce((sum, e) => sum + e.amount, 0) * 100) / 100 }
}

/**
 * The pending expenses of a repair order, for the warning when it is completed (a warning only: the order can still be completed,
 * but its profit changes once they are). Back office only, because expenses are costs.
 */
export async function getPendingExpenses(repairOrderId: string): Promise<PendingExpenses> {
  await requireRole(rolesFor("expenses.complete"))
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("expenses").select("amount, status").eq("repair_order_id", repairOrderId).eq("status", "pending").is("deleted_at", null).limit(200)
  if (error) throw new Error(`Could not load the expenses: ${error.message}`)
  return summarizePending(data)
}
