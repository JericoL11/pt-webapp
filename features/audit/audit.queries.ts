import "server-only"
import { requireRole, requireUser } from "@/lib/dal/user"
import { rolesFor } from "@/lib/dal/permissions"
import { createClient } from "@/lib/supabase/server"
import type { Json } from "@/lib/supabase/database.types"
import { LIST_MAX_ROWS, LIST_PAGE_SIZE } from "@/lib/search-params"


export type AuditAction = "create" | "update" | "delete" | "status_change"

export type AuditEntry = {
  id: number
  at: string
  action: AuditAction
  tableName: string
  recordId: string
  actorName: string | null
  actorRole: string | null
  changedFields: string[]
  oldData: Record<string, Json | undefined> | null
  newData: Record<string, Json | undefined> | null
  remarks: string | null
}

type Row = {
  id: number
  created_at: string
  action: AuditAction
  table_name: string
  record_id: string
  actor_name: string | null
  actor_role: string | null
  changed_fields: string[] | null
  old_data: Json | null
  new_data: Json | null
  remarks: string | null
}

const COLUMNS =
  "id, created_at, action, table_name, record_id, actor_name, actor_role, changed_fields, old_data, new_data, remarks"

function asObject(value: Json | null): Record<string, Json | undefined> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null
}

function toEntry(r: Row): AuditEntry {
  return {
    id: r.id,
    at: r.created_at,
    action: r.action,
    tableName: r.table_name,
    recordId: r.record_id,
    actorName: r.actor_name,
    actorRole: r.actor_role,
    changedFields: r.changed_fields ?? [],
    oldData: asObject(r.old_data),
    newData: asObject(r.new_data),
    remarks: r.remarks,
  }
}

/** A vehicle's `brand_id` reads as the brand's name: an id means nothing to a person. */
async function withBrandNames(supabase: Awaited<ReturnType<typeof createClient>>, entries: AuditEntry[]): Promise<AuditEntry[]> {
  const sides = (e: AuditEntry) => [e.oldData, e.newData]
  if (!entries.some((e) => e.tableName === "vehicles" && sides(e).some((d) => d?.brand_id))) return entries
  const { data, error } = await supabase.from("vehicle_brands").select("id, name").limit(LIST_MAX_ROWS)
  if (error) throw new Error(`Could not load the history: ${error.message}`)
  const names = new Map(data.map((b) => [b.id, b.name]))
  const named = (d: AuditEntry["oldData"]) =>
    d && typeof d.brand_id === "string" ? { ...d, brand_id: names.get(d.brand_id) ?? d.brand_id } : d
  return entries.map((e) => (e.tableName === "vehicles" ? { ...e, oldData: named(e.oldData), newData: named(e.newData) } : e))
}

export type AuditFilters = { table?: string; action?: AuditAction; limit?: number }

/** Admin's Transaction logs page: every change on every table, newest first. */
export async function listAuditLogs(filters: AuditFilters) {
  await requireRole(rolesFor("auditLogs.view"))
  const supabase = await createClient()

  const limit = Math.min(Math.max(1, filters.limit ?? LIST_PAGE_SIZE), LIST_MAX_ROWS)
  let query = supabase
    .from("audit_logs")
    .select(COLUMNS, { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(0, limit - 1)
  if (filters.table) query = query.eq("table_name", filters.table)
  if (filters.action) query = query.eq("action", filters.action)

  // The action cards count the entries of the chosen table for each action, whatever action is chosen (see StatusCards). One cheap
  // count per action: the log is append-only and can be long, so it is counted by the database, not read.
  const ACTIONS: AuditAction[] = ["create", "update", "status_change", "delete"]
  const counted = ACTIONS.map(async (a) => {
    let q = supabase.from("audit_logs").select("id", { count: "exact", head: true }).eq("action", a)
    if (filters.table) q = q.eq("table_name", filters.table)
    const { count: n, error: countError } = await q
    if (countError) throw new Error(`Could not load the transaction logs: ${countError.message}`)
    return [a, n ?? 0] as const
  })

  const [{ data, error, count }, counts] = await Promise.all([query, Promise.all(counted)])
  if (error) throw new Error(`Could not load the transaction logs: ${error.message}`)

  return { entries: await withBrandNames(supabase, (data as Row[]).map(toEntry)), total: count ?? 0, counts: Object.fromEntries(counts) as Record<string, number> }
}

/** Tables that appear in the log, for the filter. */
export async function listAuditTables(): Promise<string[]> {
  await requireRole(rolesFor("auditLogs.view"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("audit_logs").select("table_name").limit(5000)
  if (error) throw new Error(`Could not load the transaction logs: ${error.message}`)
  return [...new Set(data.map((r) => r.table_name))].sort()
}

/**
 * The full change history of one record and its children (a repair order with its payments),
 * newest first. Used by the History tab on details pages; RLS decides what each role may see.
 */
export async function getRecordHistory(tableName: string, recordId: string): Promise<AuditEntry[]> {
  await requireUser()
  // These two values go into a PostgREST filter string: allow only table-name and uuid shapes.
  if (!/^[a-z_]+$/.test(tableName) || !/^[0-9a-f-]{36}$/i.test(recordId)) {
    throw new Error("Invalid history request.")
  }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("audit_logs")
    .select(COLUMNS)
    .or(`and(table_name.eq.${tableName},record_id.eq.${recordId}),and(parent_table.eq.${tableName},parent_id.eq.${recordId})`)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(200)
  if (error) throw new Error(`Could not load the history: ${error.message}`)
  return withBrandNames(supabase, (data as Row[]).map(toEntry))
}
