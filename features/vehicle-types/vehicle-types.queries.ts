import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { LIST_MAX_ROWS } from "@/lib/search-params"
import { createClient } from "@/lib/supabase/server"

export type VehicleTypeRow = { id: string; name: string; isActive: boolean; vehicles: number; createdAt: string }

/** Every vehicle type with the number of vehicles that have it, by name. */
export async function listVehicleTypes() {
  const user = await requireRole(rolesFor("vehicleTypes.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("vehicle_types")
    .select("id, name, is_active, created_at, vehicles(count)")
    .is("vehicles.deleted_at", null)
    .is("deleted_at", null)
    .order("name")
    .limit(LIST_MAX_ROWS)
  if (error) throw new Error(`Could not load the vehicle types: ${error.message}`)

  const rows: VehicleTypeRow[] = data.map((b) => ({ id: b.id, name: b.name, isActive: b.is_active, vehicles: b.vehicles[0]?.count ?? 0, createdAt: b.created_at }))
  return { rows, canManage: can(user.role, "vehicleTypes.manage") }
}

export type VehicleTypeDetails = { id: string; name: string; isActive: boolean; createdAt: string }

/** One type for the edit form. Null when it does not exist. */
export async function getVehicleType(id: string): Promise<VehicleTypeDetails | null> {
  await requireRole(rolesFor("vehicleTypes.manage"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("vehicle_types").select("id, name, is_active, created_at").eq("id", id).is("deleted_at", null).maybeSingle()
  if (error) throw new Error(`Could not load the vehicle type: ${error.message}`)
  return data ? { id: data.id, name: data.name, isActive: data.is_active, createdAt: data.created_at } : null
}

export type TypeChoice = { id: string; name: string; isActive: boolean }

/** The vehicle types for the vehicle form: everyone who edits a vehicle reads them. The form offers only the active ones. */
export async function listTypeChoices(): Promise<TypeChoice[]> {
  await requireRole(rolesFor("customers.edit"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("vehicle_types").select("id, name, is_active").is("deleted_at", null).order("name").limit(LIST_MAX_ROWS)
  if (error) throw new Error(`Could not load the vehicle types: ${error.message}`)
  return data.map((b) => ({ id: b.id, name: b.name, isActive: b.is_active }))
}

export type TypeVehicle = { id: string; customerId: string; customerName: string; label: string; brand: string | null; model: string | null }

/** The vehicles that have this type, for its details page. */
export async function listTypeVehicles(typeId: string): Promise<TypeVehicle[]> {
  await requireRole(rolesFor("vehicleTypes.manage"))
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("vehicles")
    .select("id, customer_id, vehicle_brands(name), make_model, plate_no, chassis_no, serial_no, customers!inner(name)")
    .eq("vehicle_type_id", typeId)
    .is("deleted_at", null)
    .is("customers.deleted_at", null)
    .order("created_at")
    .limit(LIST_MAX_ROWS)
  if (error) throw new Error(`Could not load the vehicles: ${error.message}`)
  return data.map((v) => ({
    id: v.id,
    customerId: v.customer_id,
    customerName: v.customers.name,
    label: v.plate_no ?? v.chassis_no ?? v.serial_no ?? "—",
    brand: v.vehicle_brands?.name ?? null,
    model: v.make_model,
  }))
}
