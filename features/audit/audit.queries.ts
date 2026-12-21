import "server-only"
import { requireRole, requireUser } from "@/lib/dal/user"
import { rolesFor } from "@/lib/dal/permissions"
import { createClient } from "@/lib/supabase/server"
import type { Json } from "@/lib/supabase/database.types"

export const AUDIT_PAGE_SIZE = 25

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

export type AuditFilters = { table?: string; action?: AuditAction; page?: number }

/** Admin's Transaction logs page: every change on every table, newest first. */
export async function listAuditLogs(filters: AuditFilters) {
  await requireRole(rolesFor("auditLogs.view"))
  const supabase = await createClient()

  const page = Math.max(1, filters.page ?? 1)
  const from = (page - 1) * AUDIT_PAGE_SIZE
  let query = supabase
    .from("audit_logs")
    .select(COLUMNS, { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + AUDIT_PAGE_SIZE - 1)
  if (filters.table) query = query.eq("table_name", filters.table)
  if (filters.action) query = query.eq("action", filters.action)

  const { data, error, count } = await query
  if (error) throw new Error(`Could not load the transaction logs: ${error.message}`)

  const total = count ?? 0
  return {
    entries: (data as Row[]).map(toEntry),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
  }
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
  return (data as Row[]).map(toEntry)
}
