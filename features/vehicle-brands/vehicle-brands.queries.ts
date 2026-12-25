import "server-only"
import { can, rolesFor } from "@/lib/dal/permissions"
import { requireRole } from "@/lib/dal/user"
import { LIST_MAX_ROWS } from "@/lib/search-params"
import { createClient } from "@/lib/supabase/server"

export type BrandRow = { id: string; name: string; isActive: boolean; vehicles: number }

/** Every vehicle brand with the number of vehicles that have it, by name. */
export async function listBrands() {
  const user = await requireRole(rolesFor("vehicleBrands.manage"))
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("vehicle_brands")
    .select("id, name, is_active, vehicles(count)")
    .is("vehicles.deleted_at", null)
    .order("name")
    .limit(LIST_MAX_ROWS)
  if (error) throw new Error(`Could not load the brands: ${error.message}`)

  const rows: BrandRow[] = data.map((b) => ({ id: b.id, name: b.name, isActive: b.is_active, vehicles: b.vehicles[0]?.count ?? 0 }))
  return { rows, canManage: can(user.role, "vehicleBrands.manage") }
}

export type BrandDetails = { id: string; name: string; isActive: boolean }

/** One brand for the edit form. Null when it does not exist. */
export async function getBrand(id: string): Promise<BrandDetails | null> {
  await requireRole(rolesFor("vehicleBrands.manage"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("vehicle_brands").select("id, name, is_active").eq("id", id).maybeSingle()
  if (error) throw new Error(`Could not load the brand: ${error.message}`)
  return data ? { id: data.id, name: data.name, isActive: data.is_active } : null
}

export type BrandChoice = { id: string; name: string; isActive: boolean }

/** The brands for the vehicle form: everyone who edits a vehicle reads them. The form offers only the active ones. */
export async function listBrandChoices(): Promise<BrandChoice[]> {
  await requireRole(rolesFor("customers.edit"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("vehicle_brands").select("id, name, is_active").order("name").limit(LIST_MAX_ROWS)
  if (error) throw new Error(`Could not load the brands: ${error.message}`)
  return data.map((b) => ({ id: b.id, name: b.name, isActive: b.is_active }))
}
