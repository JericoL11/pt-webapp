import "server-only"
import { io } from "next/cache"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { countBy, LIST_MAX_ROWS, LIST_PAGE_SIZE } from "@/lib/search-params"

// The shop has hundreds of customers, not millions: read once, then filter and cut to the requested size.
const MAX_ROWS = LIST_MAX_ROWS
const MAX_VEHICLES = 5000

export type CustomerRow = {
  id: string
  name: string
  contactPerson: string | null
  phone: string | null
  isVip: boolean
  vehicleCount: number
}

export type CustomerFilters = { q?: string; vip?: "vip" | "regular"; limit?: number }

/** Customers for the list page. Searching also matches a vehicle's plate, chassis or serial number. Everyone signed in may read. */
export async function listCustomers(filters: CustomerFilters) {
  const user = await requireRole(rolesFor("customers.view"))
  const supabase = await createClient()

  const [customers, vehicles] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, contact_person, phone, email, is_vip")
      .is("deleted_at", null)
      .order("name")
      .limit(MAX_ROWS),
    supabase
      .from("vehicles")
      .select("customer_id, plate_no, chassis_no, serial_no")
      .is("deleted_at", null)
      .limit(MAX_VEHICLES),
  ])
  if (customers.error) throw new Error(`Could not load customers: ${customers.error.message}`)
  if (vehicles.error) throw new Error(`Could not load customers: ${vehicles.error.message}`)

  const identifiers = new Map<string, string[]>()
  for (const v of vehicles.data) {
    const list = identifiers.get(v.customer_id) ?? []
    list.push(...[v.plate_no, v.chassis_no, v.serial_no].filter((x): x is string => Boolean(x)))
    identifiers.set(v.customer_id, list)
  }
  const counts = new Map<string, number>()
  for (const v of vehicles.data) counts.set(v.customer_id, (counts.get(v.customer_id) ?? 0) + 1)

  let rows = customers.data.map((c) => ({
    row: {
      id: c.id,
      name: c.name,
      contactPerson: c.contact_person,
      phone: c.phone,
      isVip: c.is_vip,
      vehicleCount: counts.get(c.id) ?? 0,
    } satisfies CustomerRow,
    haystack: [c.name, c.contact_person, c.phone, c.email, ...(identifiers.get(c.id) ?? [])],
  }))

  const q = filters.q?.trim().toLowerCase()
  if (q) rows = rows.filter((r) => r.haystack.some((v) => v?.toLowerCase().includes(q)))
  // The VIP cards count the rows that match everything except the VIP filter (see StatusCards).
  const vipCounts = countBy(rows.map((r) => (r.row.isVip ? "vip" : "regular")))
  if (filters.vip === "vip") rows = rows.filter((r) => r.row.isVip)
  if (filters.vip === "regular") rows = rows.filter((r) => !r.row.isVip)

  const total = rows.length
  return {
    counts: vipCounts,
    rows: rows.slice(0, filters.limit ?? LIST_PAGE_SIZE).map((r) => r.row),
    total,
    canEdit: can(user.role, "customers.edit"),
  }
}

export type VehicleRow = {
  id: string
  unitType: string | null
  makeModel: string | null
  plateNo: string | null
  chassisNo: string | null
  serialNo: string | null
  warrantyUntil: string | null
  notes: string | null
  /** True while the warranty date has not passed; null when no warranty date is set. */
  underWarranty: boolean | null
}

export type CustomerDetails = {
  id: string
  name: string
  contactPerson: string | null
  phone: string | null
  email: string | null
  address: string | null
  isVip: boolean
  vehicles: VehicleRow[]
}

/** One customer with its vehicles, for the details page. Null when it does not exist. */
export async function getCustomer(id: string): Promise<CustomerDetails | null> {
  await requireRole(rolesFor("customers.view"))
  const supabase = await createClient()

  const [customer, vehicles] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, contact_person, phone, email, address, is_vip")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("vehicles")
      .select("id, unit_type, make_model, plate_no, chassis_no, serial_no, warranty_until, notes")
      .eq("customer_id", id)
      .is("deleted_at", null)
      .order("created_at"),
  ])
  if (customer.error) throw new Error(`Could not load the customer: ${customer.error.message}`)
  if (vehicles.error) throw new Error(`Could not load the customer: ${vehicles.error.message}`)
  if (!customer.data) return null
  const c = customer.data

  // Today's date reads the clock: mark it as request-time work first (see nextjs-16.md).
  await io()
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())

  return {
    id: c.id,
    name: c.name,
    contactPerson: c.contact_person,
    phone: c.phone,
    email: c.email,
    address: c.address,
    isVip: c.is_vip,
    vehicles: vehicles.data.map((v) => ({
      id: v.id,
      unitType: v.unit_type,
      makeModel: v.make_model,
      plateNo: v.plate_no,
      chassisNo: v.chassis_no,
      serialNo: v.serial_no,
      warrantyUntil: v.warranty_until,
      notes: v.notes,
      underWarranty: v.warranty_until === null ? null : v.warranty_until >= today,
    })),
  }
}
