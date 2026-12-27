import "server-only"
import { io } from "next/cache"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { createClient } from "@/lib/supabase/server"
import { LIST_MAX_ROWS } from "@/lib/search-params"

// The shop has hundreds of customers, not millions: read them all; the list's table searches, sorts and pages them.
const MAX_ROWS = LIST_MAX_ROWS
const MAX_VEHICLES = 5000
const MAX_CONTACTS = 5000

export type CustomerRow = {
  id: string
  name: string
  /** The main contact's name, and how many others there are. */
  contactPerson: string | null
  otherContacts: number
  phone: string | null
  /** When the record was added (a database timestamp). */
  createdAt: string
  isVip: boolean
  vehicleCount: number
  /** Words the search box should also find that are not shown: email, TIN, every contact, and each vehicle's plate, chassis, serial and engine number. */
  keywords: string
}

/** Customers for the list page. Everyone signed in may read. */
export async function listCustomers() {
  const user = await requireRole(rolesFor("customers.view"))
  const supabase = await createClient()

  const [customers, vehicles, contacts] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, tin, phone, email, is_vip, created_at")
      .is("deleted_at", null)
      .order("name")
      .limit(MAX_ROWS),
    supabase
      .from("vehicles")
      .select("customer_id, plate_no, chassis_no, serial_no, engine_no")
      .is("deleted_at", null)
      .limit(MAX_VEHICLES),
    supabase
      .from("customer_contacts")
      .select("customer_id, position, name, phone, is_main")
      .is("deleted_at", null)
      .order("created_at")
      .limit(MAX_CONTACTS),
  ])
  if (customers.error) throw new Error(`Could not load customers: ${customers.error.message}`)
  if (vehicles.error) throw new Error(`Could not load customers: ${vehicles.error.message}`)

  const identifiers = new Map<string, string[]>()
  for (const v of vehicles.data) {
    const list = identifiers.get(v.customer_id) ?? []
    list.push(...[v.plate_no, v.chassis_no, v.serial_no, v.engine_no].filter((x): x is string => Boolean(x)))
    identifiers.set(v.customer_id, list)
  }
  const counts = new Map<string, number>()
  for (const v of vehicles.data) counts.set(v.customer_id, (counts.get(v.customer_id) ?? 0) + 1)

  if (contacts.error) throw new Error(`Could not load customers: ${contacts.error.message}`)
  const people = new Map<string, typeof contacts.data>()
  for (const k of contacts.data) people.set(k.customer_id, [...(people.get(k.customer_id) ?? []), k])

  const rows: CustomerRow[] = customers.data.map((c) => ({
    id: c.id,
    name: c.name,
    contactPerson: (people.get(c.id)?.find((k) => k.is_main) ?? people.get(c.id)?.[0])?.name ?? null,
    otherContacts: Math.max(0, (people.get(c.id)?.length ?? 0) - 1),
    phone: c.phone,
    createdAt: c.created_at,
    isVip: c.is_vip,
    vehicleCount: counts.get(c.id) ?? 0,
    keywords: [c.email, c.tin, ...(people.get(c.id) ?? []).flatMap((k) => [k.name, k.position, k.phone]), ...(identifiers.get(c.id) ?? [])].filter(Boolean).join(" "),
  }))

  return { rows, canEdit: can(user.role, "customers.edit") }
}

export type VehicleRow = {
  id: string
  typeId: string | null
  unitType: string | null
  brandId: string | null
  brand: string | null
  makeModel: string | null
  plateNo: string | null
  chassisNo: string | null
  serialNo: string | null
  engineNo: string | null
  purchaseDate: string | null
  warrantyMonths: number | null
  warrantyUntil: string | null
  notes: string | null
  /** True while the warranty date has not passed; null when no warranty date is set. */
  underWarranty: boolean | null
}

export type ContactRow = { id: string; position: string | null; name: string; phone: string | null; isMain: boolean }

export type CustomerDetails = {
  id: string
  name: string
  tin: string | null
  /** The main contact first. */
  contacts: ContactRow[]
  phone: string | null
  email: string | null
  address: string | null
  /** When the record was added (a database timestamp). */
  createdAt: string
  isVip: boolean
  vehicles: VehicleRow[]
}

/** One customer with its vehicles, for the details page. Null when it does not exist. */
export async function getCustomer(id: string): Promise<CustomerDetails | null> {
  await requireRole(rolesFor("customers.view"))
  const supabase = await createClient()

  const [customer, vehicles, contacts] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, tin, phone, email, address, is_vip, created_at")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle(),
    supabase
      .from("vehicles")
      .select("id, vehicle_type_id, vehicle_types(name), brand_id, vehicle_brands(name), make_model, plate_no, chassis_no, serial_no, engine_no, purchase_date, warranty_months, warranty_until, notes")
      .eq("customer_id", id)
      .is("deleted_at", null)
      .order("created_at"),
    supabase
      .from("customer_contacts")
      .select("id, position, name, phone, is_main")
      .eq("customer_id", id)
      .is("deleted_at", null)
      .order("is_main", { ascending: false })
      .order("created_at"),
  ])
  if (contacts.error) throw new Error(`Could not load the customer: ${contacts.error.message}`)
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
    tin: c.tin,
    contacts: contacts.data.map((k) => ({ id: k.id, position: k.position, name: k.name, phone: k.phone, isMain: k.is_main })),
    phone: c.phone,
    email: c.email,
    address: c.address,
    createdAt: c.created_at,
    isVip: c.is_vip,
    vehicles: vehicles.data.map((v) => ({
      id: v.id,
      typeId: v.vehicle_type_id,
      unitType: v.vehicle_types?.name ?? null,
      brandId: v.brand_id,
      brand: v.vehicle_brands?.name ?? null,
      makeModel: v.make_model,
      plateNo: v.plate_no,
      chassisNo: v.chassis_no,
      serialNo: v.serial_no,
      engineNo: v.engine_no,
      purchaseDate: v.purchase_date,
      warrantyMonths: v.warranty_months,
      warrantyUntil: v.warranty_until,
      notes: v.notes,
      underWarranty: v.warranty_until === null ? null : v.warranty_until >= today,
    })),
  }
}
