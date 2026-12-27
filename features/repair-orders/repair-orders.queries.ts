import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"
import type { ChargeType } from "./repair-orders.schema"
import { countBy, LIST_MAX_ROWS, LIST_PAGE_SIZE, type ListParams, listParams, searchWords } from "@/lib/search-params"

type Workflow = Database["public"]["Enums"]["workflow_status"]
type Payment = Database["public"]["Enums"]["payment_status"]

// The shop has a few thousand repair orders at most: read the newest, filter, then cut to the requested size.
const MAX_ROWS = LIST_MAX_ROWS
const MAX_VEHICLES = 5000

export type RepairOrderRow = {
  id: string
  roNo: string
  /** 2026-0001, …: the order's identity number, given by the database; never changes. */
  transactionNo: string
  roDate: string
  /** When the record was added (a database timestamp). */
  createdAt: string
  customerName: string
  /** What a person calls the unit: plate, else chassis or serial number; null when none was chosen. */
  vehicleLabel: string | null
  /** The unit's chassis number, from its vehicle record. */
  chassisNo: string | null
  isWarranty: boolean
  status: Workflow
  paymentStatus: Payment
  totalQuotation: number
  /** Expenses of this order that are not completed yet. Back office only (expenses are costs); always 0 for everyone else. */
  pendingExpenses: number
  /** Words the list's search box should also find that are not shown: document number, chassis and serial numbers. */
  keywords: string
}

export type RepairOrderFilters = { q?: string; status?: Workflow; payment?: Payment; limit?: number }

type VehicleParts = { plate_no: string | null; chassis_no: string | null; serial_no: string | null }
const vehicleName = (v: VehicleParts | undefined) => (v ? (v.plate_no ?? v.chassis_no ?? v.serial_no ?? "Vehicle") : null)

/** Repair orders for the list page, newest first. Everyone signed in may read. */
export async function listRepairOrders(filters: RepairOrderFilters) {
  const user = await requireRole(rolesFor("repairOrders.view"))
  const supabase = await createClient()

  const seesCosts = can(user.role, "repairOrders.costs")
  const [orders, customers, vehicles, pendingExpenses] = await Promise.all([
    supabase
      .from("repair_orders")
      .select("id, ro_no, transaction_no, doc_no, ro_date, customer_id, vehicle_id, is_warranty, status, payment_status, total_quotation, created_at")
      .is("deleted_at", null)
      .order("ro_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(MAX_ROWS),
    supabase.from("customers").select("id, name").is("deleted_at", null).limit(MAX_ROWS * 10),
    supabase.from("vehicles").select("id, plate_no, chassis_no, serial_no").is("deleted_at", null).limit(MAX_VEHICLES),
    // Only the pending ones, so this stays short however many expenses exist; Staff never ask for it.
    seesCosts
      ? supabase.from("expenses").select("repair_order_id").eq("status", "pending").not("repair_order_id", "is", null).is("deleted_at", null).limit(MAX_ROWS * 5)
      : Promise.resolve({ data: [] as { repair_order_id: string | null }[], error: null }),
  ])
  if (pendingExpenses.error) throw new Error(`Could not load repair orders: ${pendingExpenses.error.message}`)
  if (orders.error) throw new Error(`Could not load repair orders: ${orders.error.message}`)
  if (customers.error) throw new Error(`Could not load repair orders: ${customers.error.message}`)
  if (vehicles.error) throw new Error(`Could not load repair orders: ${vehicles.error.message}`)

  const customerName = new Map(customers.data.map((c) => [c.id, c.name]))
  const vehicleById = new Map(vehicles.data.map((v) => [v.id, v]))
  const pendingByOrder = new Map<string, number>()
  for (const e of pendingExpenses.data) if (e.repair_order_id) pendingByOrder.set(e.repair_order_id, (pendingByOrder.get(e.repair_order_id) ?? 0) + 1)

  let rows = orders.data.map((o) => {
    const vehicle = o.vehicle_id ? vehicleById.get(o.vehicle_id) : undefined
    return {
      row: {
        id: o.id,
        roNo: o.ro_no,
        transactionNo: o.transaction_no,
        roDate: o.ro_date,
        createdAt: o.created_at,
        customerName: customerName.get(o.customer_id) ?? "—",
        vehicleLabel: vehicleName(vehicle),
        chassisNo: vehicle?.chassis_no ?? null,
        isWarranty: o.is_warranty,
        status: o.status,
        paymentStatus: o.payment_status,
        totalQuotation: o.total_quotation ?? 0,
        pendingExpenses: pendingByOrder.get(o.id) ?? 0,
        keywords: [o.doc_no, vehicle?.chassis_no, vehicle?.serial_no].filter(Boolean).join(" "),
      } satisfies RepairOrderRow,
      haystack: [o.ro_no, o.transaction_no, o.doc_no, customerName.get(o.customer_id), vehicle?.plate_no, vehicle?.chassis_no, vehicle?.serial_no],
    }
  })

  const q = filters.q?.trim().toLowerCase()
  if (q) rows = rows.filter((r) => r.haystack.some((v) => v?.toLowerCase().includes(q)))
  if (filters.payment) rows = rows.filter((r) => r.row.paymentStatus === filters.payment)
  // The status cards count the rows that match everything except the status filter (see StatusCards).
  const counts = countBy(rows.map((r) => r.row.status))
  if (filters.status) rows = rows.filter((r) => r.row.status === filters.status)

  return {
    counts,
    rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE).map((r) => r.row),
    total: rows.length,
    canAdd: can(user.role, "repairOrders.edit"),
  }
}

const STATUSES = ["pending", "completed", "cancelled"] as const satisfies readonly Workflow[]

/** The list's sortable columns: the id in the URL (`?sort=`) and the column of `v_repair_order_list` it sorts by. */
const SORT_COLUMNS = { roNo: "ro_no", transactionNo: "transaction_no", date: "ro_date", customer: "customer_name", status: "status", payment: "payment_status", total: "total_quotation", created: "created_at" } as const

/** Reads the Repair orders list's place from the page's search params. */
export const repairOrderListParams = (sp: Record<string, string | string[] | undefined>) =>
  listParams(sp, { cards: STATUSES, sortable: Object.keys(SORT_COLUMNS) })

/**
 * One page of the Repair orders list, newest first unless a column is sorted. The search and the status card are applied in the
 * database (`v_repair_order_list.search_text`, every word must appear), so there is no limit on how many orders exist.
 * Also returns the matching total and the count per status for the cards. Everyone signed in may read.
 */
export async function pageRepairOrders(p: ListParams) {
  const user = await requireRole(rolesFor("repairOrders.view"))
  const supabase = await createClient()
  const words = searchWords(p.q)
  const columns = "id, ro_no, transaction_no, ro_date, customer_name, vehicle_label, chassis_no, is_warranty, status, payment_status, total_quotation, created_at"

  const searched = <Q extends { ilike: (column: string, pattern: string) => Q }>(query: Q) => words.reduce((q, w) => q.ilike("search_text", w), query)
  const countOf = (status?: Workflow) => {
    const q = searched(supabase.from("v_repair_order_list").select("id", { count: "exact", head: true }))
    return status ? q.eq("status", status) : q
  }
  const pageOf = (page: number) => {
    let q = searched(supabase.from("v_repair_order_list").select(columns))
    if (p.card) q = q.eq("status", p.card as Workflow)
    if (p.sort) q = q.order(SORT_COLUMNS[p.sort as keyof typeof SORT_COLUMNS], { ascending: !p.desc, nullsFirst: false })
    return q.order("ro_date", { ascending: false }).order("created_at", { ascending: false }).range((page - 1) * p.size, page * p.size - 1)
  }

  const [counted, all, ...perStatus] = await Promise.all([
    p.card ? countOf(p.card as Workflow) : countOf(),
    words.length || p.card ? supabase.from("v_repair_order_list").select("id", { count: "exact", head: true }) : Promise.resolve(null),
    ...STATUSES.map((s) => countOf(s)),
  ])
  for (const r of [counted, all, ...perStatus]) if (r?.error) throw new Error(`Could not load repair orders: ${r.error.message}`)
  const total = counted.count ?? 0
  // A page past the end (rows were deleted, or a hand-edited URL) shows the last page instead.
  const page = Math.min(p.page, Math.max(1, Math.ceil(total / p.size)))
  const orders = await pageOf(page)
  if (orders.error) throw new Error(`Could not load repair orders: ${orders.error.message}`)

  // "2 expenses pending" is back office only (expenses are costs), and only for the orders on this page.
  const ids = orders.data.map((o) => o.id).filter((id): id is string => id !== null)
  const pendingByOrder = new Map<string, number>()
  if (can(user.role, "repairOrders.costs") && ids.length) {
    const pending = await supabase.from("expenses").select("repair_order_id").eq("status", "pending").in("repair_order_id", ids).is("deleted_at", null)
    if (pending.error) throw new Error(`Could not load repair orders: ${pending.error.message}`)
    for (const e of pending.data) if (e.repair_order_id) pendingByOrder.set(e.repair_order_id, (pendingByOrder.get(e.repair_order_id) ?? 0) + 1)
  }

  const rows = orders.data.map(
    (o): RepairOrderRow => ({
      id: o.id ?? "",
      roNo: o.ro_no ?? "",
      transactionNo: o.transaction_no ?? "",
      roDate: o.ro_date ?? "",
      createdAt: o.created_at ?? "",
      customerName: o.customer_name ?? "—",
      vehicleLabel: o.vehicle_label,
      chassisNo: o.chassis_no,
      isWarranty: o.is_warranty ?? false,
      status: o.status ?? "pending",
      paymentStatus: o.payment_status ?? "unpaid",
      totalQuotation: o.total_quotation ?? 0,
      pendingExpenses: (o.id && pendingByOrder.get(o.id)) || 0,
      keywords: "",
    })
  )

  return {
    rows,
    paging: {
      ...p,
      page,
      path: "/repair-orders",
      total,
      counts: Object.fromEntries(STATUSES.map((s, i) => [s, perStatus[i].count ?? 0])),
      any: (all ? all.count : counted.count) ? true : false,
    },
    canAdd: can(user.role, "repairOrders.edit"),
  }
}

export type PaymentRow = { id: string; paidOn: string; amount: number; reference: string | null; notes: string | null }

export type RepairOrderDetails = {
  id: string
  roNo: string
  /** 2026-0001, …: given by the database; never changes. */
  transactionNo: string
  docNo: string | null
  roDate: string
  /** When the record was added (a database timestamp). */
  createdAt: string
  customerId: string
  customerName: string
  vehicleId: string | null
  vehicleLabel: string | null
  vehicleDetail: string | null
  chassisNo: string | null
  reportedProblem: string | null
  scopeOfRepair: string | null
  isWarranty: boolean
  /** The sums of the `charges` of each type. */
  vatEnabled: boolean
  vatAmount: number
  partsCharge: number
  laborCharge: number
  charges: { id: string; type: ChargeType; description: string; quantity: number; amount: number }[]
  mobilization: number
  miscellaneous: number
  discountPercent: number
  discountAmount: number
  /** After the discount. */
  totalQuotation: number
  status: Workflow
  paymentStatus: Payment
  remarks: string | null
  payments: PaymentRow[]
  amountPaid: number
  balance: number
}

/** One repair order with its payments, for the details and edit pages. Null when it does not exist. */
export async function getRepairOrder(id: string): Promise<RepairOrderDetails | null> {
  await requireRole(rolesFor("repairOrders.view"))
  const supabase = await createClient()

  const order = await supabase
    .from("repair_orders")
    .select(
      "id, ro_no, transaction_no, doc_no, ro_date, customer_id, vehicle_id, reported_problem, scope_of_repair, is_warranty, labor_charge, parts_charge, mobilization, miscellaneous, discount_percent, discount_amount, vat_enabled, vat_amount, total_quotation, status, payment_status, remarks, created_at"
    )
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle()
  if (order.error) throw new Error(`Could not load the repair order: ${order.error.message}`)
  if (!order.data) return null
  const o = order.data

  const [customer, vehicle, payments, labor] = await Promise.all([
    supabase.from("customers").select("name").eq("id", o.customer_id).maybeSingle(),
    o.vehicle_id
      ? supabase.from("vehicles").select("vehicle_types(name), vehicle_brands(name), make_model, plate_no, chassis_no, serial_no").eq("id", o.vehicle_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("payments")
      .select("id, paid_on, amount, reference, notes")
      .eq("repair_order_id", id)
      .is("deleted_at", null)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("repair_order_labor").select("id, charge_type, description, quantity, amount").eq("repair_order_id", id).is("deleted_at", null).order("created_at"),
  ])
  for (const r of [customer, vehicle, payments, labor]) {
    if (r.error) throw new Error(`Could not load the repair order: ${r.error.message}`)
  }

  const paymentRows = (payments.data ?? []).map((p) => ({
    id: p.id, paidOn: p.paid_on, amount: p.amount, reference: p.reference, notes: p.notes,
  }))
  const amountPaid = Math.round(paymentRows.reduce((sum, p) => sum + p.amount, 0) * 100) / 100
  const total = o.total_quotation ?? 0

  return {
    id: o.id,
    roNo: o.ro_no,
    transactionNo: o.transaction_no,
    docNo: o.doc_no,
    roDate: o.ro_date,
    createdAt: o.created_at,
    customerId: o.customer_id,
    customerName: customer.data?.name ?? "—",
    vehicleId: o.vehicle_id,
    vehicleLabel: vehicleName(vehicle.data ?? undefined),
    vehicleDetail: vehicle.data ? [vehicle.data.vehicle_types?.name, vehicle.data.vehicle_brands?.name, vehicle.data.make_model].filter(Boolean).join(" · ") || null : null,
    chassisNo: vehicle.data?.chassis_no ?? null,
    reportedProblem: o.reported_problem,
    scopeOfRepair: o.scope_of_repair,
    isWarranty: o.is_warranty,
    vatEnabled: o.vat_enabled,
    vatAmount: o.vat_amount ?? 0,
    partsCharge: o.parts_charge,
    laborCharge: Math.round((o.labor_charge - o.parts_charge) * 100) / 100,
    charges: (labor.data ?? []).map((l) => ({ id: l.id, type: l.charge_type as ChargeType, description: l.description, quantity: l.quantity, amount: l.amount })),
    discountPercent: o.discount_percent,
    discountAmount: o.discount_amount ?? 0,
    mobilization: o.mobilization,
    miscellaneous: o.miscellaneous,
    totalQuotation: total,
    status: o.status,
    paymentStatus: o.payment_status,
    remarks: o.remarks,
    payments: paymentRows,
    amountPaid,
    balance: Math.round((total - amountPaid) * 100) / 100,
  }
}

export type FormOptions = {
  customers: { id: string; name: string; isVip: boolean }[]
  vehicles: { id: string; customerId: string; label: string; detail: string | null; chassisNo: string | null; underWarranty: boolean }[]
}

/** The choices on the repair order form: customers and their vehicles. */
export async function getFormOptions(): Promise<FormOptions> {
  await requireRole(rolesFor("repairOrders.edit"))
  const supabase = await createClient()

  const [customers, vehicles] = await Promise.all([
    supabase.from("customers").select("id, name, is_vip").is("deleted_at", null).order("name").limit(MAX_ROWS * 10),
    supabase
      .from("vehicles")
      .select("id, customer_id, vehicle_types(name), vehicle_brands(name), make_model, plate_no, chassis_no, serial_no, under_warranty")
      .is("deleted_at", null)
      .order("created_at")
      .limit(MAX_VEHICLES),
  ])
  if (customers.error) throw new Error(`Could not load the form: ${customers.error.message}`)
  if (vehicles.error) throw new Error(`Could not load the form: ${vehicles.error.message}`)

  return {
    customers: customers.data.map((c) => ({ id: c.id, name: c.name, isVip: c.is_vip })),
    vehicles: vehicles.data.map((v) => ({
      id: v.id,
      customerId: v.customer_id,
      label: vehicleName(v) ?? "Vehicle",
      detail: [v.vehicle_types?.name, v.vehicle_brands?.name, v.make_model].filter(Boolean).join(" · ") || null,
      chassisNo: v.chassis_no,
      underWarranty: v.under_warranty,
    })),
  }
}
