import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/supabase/database.types"
import { LIST_MAX_ROWS, LIST_PAGE_SIZE } from "@/lib/search-params"

type Workflow = Database["public"]["Enums"]["workflow_status"]
type Payment = Database["public"]["Enums"]["payment_status"]

// The shop has a few thousand repair orders at most: read the newest, filter, then cut to the requested size.
const MAX_ROWS = LIST_MAX_ROWS
const MAX_VEHICLES = 5000

export type RepairOrderRow = {
  id: string
  roNo: string
  roDate: string
  customerName: string
  /** What a person calls the unit: plate, else chassis or serial number; null when none was chosen. */
  vehicleLabel: string | null
  isWarranty: boolean
  status: Workflow
  paymentStatus: Payment
  totalQuotation: number
  /** Expenses of this order that are not completed yet. Back office only (expenses are costs); always 0 for everyone else. */
  pendingExpenses: number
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
      .select("id, ro_no, doc_no, ro_date, customer_id, vehicle_id, is_warranty, status, payment_status, total_quotation")
      .is("deleted_at", null)
      .order("ro_date", { ascending: false })
      .order("ro_no", { ascending: false })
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
        roDate: o.ro_date,
        customerName: customerName.get(o.customer_id) ?? "—",
        vehicleLabel: vehicleName(vehicle),
        isWarranty: o.is_warranty,
        status: o.status,
        paymentStatus: o.payment_status,
        totalQuotation: o.total_quotation ?? 0,
        pendingExpenses: pendingByOrder.get(o.id) ?? 0,
      } satisfies RepairOrderRow,
      haystack: [o.ro_no, o.doc_no, customerName.get(o.customer_id), vehicle?.plate_no, vehicle?.chassis_no, vehicle?.serial_no],
    }
  })

  const q = filters.q?.trim().toLowerCase()
  if (q) rows = rows.filter((r) => r.haystack.some((v) => v?.toLowerCase().includes(q)))
  if (filters.status) rows = rows.filter((r) => r.row.status === filters.status)
  if (filters.payment) rows = rows.filter((r) => r.row.paymentStatus === filters.payment)

  return {
    rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE).map((r) => r.row),
    total: rows.length,
    canAdd: can(user.role, "repairOrders.edit"),
  }
}

export type AssignedMechanic = { id: string; employeeNo: string; fullName: string }
export type PaymentRow = { id: string; paidOn: string; amount: number; reference: string | null; notes: string | null }

export type RepairOrderDetails = {
  id: string
  roNo: string
  docNo: string | null
  roDate: string
  customerId: string
  customerName: string
  vehicleId: string | null
  vehicleLabel: string | null
  vehicleDetail: string | null
  reportedProblem: string | null
  scopeOfRepair: string | null
  isWarranty: boolean
  laborCharge: number
  mobilization: number
  miscellaneous: number
  totalQuotation: number
  /** Only filled for roles that may see costs; null for everyone else (never sent to their browser). */
  mechanicOvertime: number | null
  status: Workflow
  paymentStatus: Payment
  remarks: string | null
  mechanics: AssignedMechanic[]
  payments: PaymentRow[]
  amountPaid: number
  balance: number
}

/** One repair order with its mechanics and payments, for the details and edit pages. Null when it does not exist. */
export async function getRepairOrder(id: string): Promise<RepairOrderDetails | null> {
  const user = await requireRole(rolesFor("repairOrders.view"))
  const canSeeCosts = can(user.role, "repairOrders.costs")
  const supabase = await createClient()

  const order = await supabase
    .from("repair_orders")
    .select(
      "id, ro_no, doc_no, ro_date, customer_id, vehicle_id, reported_problem, scope_of_repair, is_warranty, labor_charge, mobilization, miscellaneous, total_quotation, status, payment_status, remarks"
    )
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle()
  if (order.error) throw new Error(`Could not load the repair order: ${order.error.message}`)
  if (!order.data) return null
  const o = order.data

  const [customer, vehicle, assigned, payments, costs] = await Promise.all([
    supabase.from("customers").select("name").eq("id", o.customer_id).maybeSingle(),
    o.vehicle_id
      ? supabase.from("vehicles").select("unit_type, make_model, plate_no, chassis_no, serial_no").eq("id", o.vehicle_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from("repair_order_mechanics").select("employee_id").eq("repair_order_id", id).is("deleted_at", null),
    supabase
      .from("payments")
      .select("id, paid_on, amount, reference, notes")
      .eq("repair_order_id", id)
      .is("deleted_at", null)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false }),
    // A cost, read separately and only for the roles that may see it.
    canSeeCosts
      ? supabase.from("repair_orders").select("mechanic_overtime").eq("id", id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ])
  for (const r of [customer, vehicle, assigned, payments, costs]) {
    if (r.error) throw new Error(`Could not load the repair order: ${r.error.message}`)
  }

  const employeeIds = (assigned.data ?? []).map((a) => a.employee_id)
  const mechanics = employeeIds.length
    ? await supabase.from("employees").select("id, employee_no, first_name, last_name").in("id", employeeIds).order("employee_no")
    : { data: [], error: null }
  if (mechanics.error) throw new Error(`Could not load the repair order: ${mechanics.error.message}`)

  const paymentRows = (payments.data ?? []).map((p) => ({
    id: p.id, paidOn: p.paid_on, amount: p.amount, reference: p.reference, notes: p.notes,
  }))
  const amountPaid = Math.round(paymentRows.reduce((sum, p) => sum + p.amount, 0) * 100) / 100
  const total = o.total_quotation ?? 0

  return {
    id: o.id,
    roNo: o.ro_no,
    docNo: o.doc_no,
    roDate: o.ro_date,
    customerId: o.customer_id,
    customerName: customer.data?.name ?? "—",
    vehicleId: o.vehicle_id,
    vehicleLabel: vehicleName(vehicle.data ?? undefined),
    vehicleDetail: vehicle.data ? [vehicle.data.unit_type, vehicle.data.make_model].filter(Boolean).join(" · ") || null : null,
    reportedProblem: o.reported_problem,
    scopeOfRepair: o.scope_of_repair,
    isWarranty: o.is_warranty,
    laborCharge: o.labor_charge,
    mobilization: o.mobilization,
    miscellaneous: o.miscellaneous,
    totalQuotation: total,
    mechanicOvertime: canSeeCosts ? (costs.data?.mechanic_overtime ?? 0) : null,
    status: o.status,
    paymentStatus: o.payment_status,
    remarks: o.remarks,
    mechanics: mechanics.data.map((m) => ({ id: m.id, employeeNo: m.employee_no, fullName: `${m.first_name} ${m.last_name}`.trim() })),
    payments: paymentRows,
    amountPaid,
    balance: Math.round((total - amountPaid) * 100) / 100,
  }
}

export type FormOptions = {
  customers: { id: string; name: string; isVip: boolean }[]
  /** `warrantyUntil` is the vehicle's last day under warranty (an ISO date), or null when none is set. */
  vehicles: { id: string; customerId: string; label: string; detail: string | null; warrantyUntil: string | null }[]
  mechanics: { id: string; employeeNo: string; fullName: string }[]
}

/** The choices on the repair order form: customers, their vehicles and the active mechanics and helpers. */
export async function getFormOptions(): Promise<FormOptions> {
  await requireRole(rolesFor("repairOrders.edit"))
  const supabase = await createClient()

  const [customers, vehicles, mechanics] = await Promise.all([
    supabase.from("customers").select("id, name, is_vip").is("deleted_at", null).order("name").limit(MAX_ROWS * 10),
    supabase
      .from("vehicles")
      .select("id, customer_id, unit_type, make_model, plate_no, chassis_no, serial_no, warranty_until")
      .is("deleted_at", null)
      .order("created_at")
      .limit(MAX_VEHICLES),
    supabase
      .from("employees")
      .select("id, employee_no, first_name, last_name")
      .eq("employee_type", "field")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("employee_no")
      .limit(MAX_ROWS),
  ])
  if (customers.error) throw new Error(`Could not load the form: ${customers.error.message}`)
  if (vehicles.error) throw new Error(`Could not load the form: ${vehicles.error.message}`)
  if (mechanics.error) throw new Error(`Could not load the form: ${mechanics.error.message}`)

  return {
    customers: customers.data.map((c) => ({ id: c.id, name: c.name, isVip: c.is_vip })),
    vehicles: vehicles.data.map((v) => ({
      id: v.id,
      customerId: v.customer_id,
      label: vehicleName(v) ?? "Vehicle",
      detail: [v.unit_type, v.make_model].filter(Boolean).join(" · ") || null,
      warrantyUntil: v.warranty_until,
    })),
    mechanics: mechanics.data.map((m) => ({ id: m.id, employeeNo: m.employee_no, fullName: `${m.first_name} ${m.last_name}`.trim() })),
  }
}
