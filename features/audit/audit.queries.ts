import "server-only"
import { requireRole, requireUser } from "@/lib/dal/user"
import { rolesFor } from "@/lib/dal/permissions"
import { createClient } from "@/lib/supabase/server"
import type { Json } from "@/lib/supabase/database.types"
import { type ListParams, listParams, searchWords } from "@/lib/search-params"
import { ACTION_VALUES } from "./audit.labels"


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

/** A `brand_id` or `customer_id` reads as its name: an id means nothing to a person. */
async function withNames(supabase: Awaited<ReturnType<typeof createClient>>, entries: AuditEntry[]): Promise<AuditEntry[]> {
  const sources = [["brand_id", "vehicle_brands"], ["vehicle_type_id", "vehicle_types"], ["customer_id", "customers"]] as const
  let result = entries
  for (const [field, table] of sources) {
    const ids = [...new Set(result.flatMap((e) => [e.oldData?.[field], e.newData?.[field]]).filter((v): v is string => typeof v === "string"))]
    if (ids.length === 0) continue
    const { data, error } = await supabase.from(table).select("id, name").in("id", ids.slice(0, 200))
    if (error) throw new Error(`Could not load the history: ${error.message}`)
    const names = new Map(data.map((r) => [r.id, r.name]))
    const named = (d: AuditEntry["oldData"]) => {
      const id = d?.[field]
      return d && typeof id === "string" ? { ...d, [field]: names.get(id) ?? id } : d
    }
    result = result.map((e) => ({ ...e, oldData: named(e.oldData), newData: named(e.newData) }))
  }
  return result
}

const ACTIONS = [...ACTION_VALUES]
/** Column ids of the table (`?sort=`) and the view column each one sorts by. */
const SORT_COLUMNS = { when: "created_at", action: "action_label", module: "module_label", record: "record_label", who: "actor_name" } as const

export const auditListParams = (sp: Record<string, string | string[] | undefined>) =>
  listParams(sp, { cards: ACTIONS, sortable: Object.keys(SORT_COLUMNS) })

/** The module and date range of the page, on top of the table's own search, card, sort and page. Dates are Manila days. */
export type AuditFilters = { table?: string; from?: string; to?: string }

export type AuditRow = {
  id: number
  at: string
  action: AuditAction
  moduleLabel: string
  recordLabel: string | null
  actorName: string | null
  actorRole: string | null
  /** What changed, in a few words. */
  summary: string
}

const words = (field: string) => field.replace(/_id$/, "").replace(/_/g, " ")

function summaryOf(action: AuditAction, changed: string[] | null, before: Json | null, after: Json | null) {
  if (action === "status_change") {
    const from = asObject(before)?.status
    const to = asObject(after)?.status
    return typeof from === "string" && typeof to === "string" ? `${from} → ${to}` : "Status"
  }
  if (action === "create") return "New record"
  if (action === "delete") return "Removed"
  const list = (changed ?? []).map(words).join(", ")
  return list ? list.charAt(0).toUpperCase() + list.slice(1) : "—"
}

/** The start of a Manila day, or of the day after it. */
const manila = (day: string, addDays = 0) => new Date(new Date(`${day}T00:00:00+08:00`).getTime() + addDays * 86_400_000).toISOString()

/**
 * One page of Admin's Transaction logs, newest first unless a column is sorted. Search, the action card, the module and the date
 * range are applied in the database (`v_audit_log_list`). Also returns the matching total and the count per action for the cards.
 */
export async function pageAuditLogs(p: ListParams, f: AuditFilters) {
  await requireRole(rolesFor("auditLogs.view"))
  const supabase = await createClient()
  const found = searchWords(p.q)

  type Filterable<Q> = { ilike: (c: string, v: string) => Q; eq: (c: string, v: string) => Q; gte: (c: string, v: string) => Q; lt: (c: string, v: string) => Q }
  const filtered = <Q extends Filterable<Q>>(query: Q) => {
    let q = found.reduce((acc, w) => acc.ilike("search_text", w), query)
    if (f.table) q = q.eq("table_name", f.table)
    if (f.from) q = q.gte("created_at", manila(f.from))
    if (f.to) q = q.lt("created_at", manila(f.to, 1))
    return q
  }
  const countOf = (action?: AuditAction) => {
    const q = filtered(supabase.from("v_audit_log_list").select("id", { count: "exact", head: true }))
    return action ? q.eq("action", action) : q
  }

  const [counted, all, ...perAction] = await Promise.all([
    p.card ? countOf(p.card as AuditAction) : countOf(),
    supabase.from("audit_logs").select("id", { count: "exact", head: true }),
    ...ACTIONS.map((a) => countOf(a)),
  ])
  for (const r of [counted, all, ...perAction]) if (r.error) throw new Error(`Could not load the transaction logs: ${r.error.message}`)
  const total = counted.count ?? 0
  const page = Math.min(p.page, Math.max(1, Math.ceil(total / p.size)))

  let query = filtered(
    supabase.from("v_audit_log_list").select("id, created_at, action, module_label, record_label, actor_name, actor_role, changed_fields, old_data, new_data")
  )
  if (p.card) query = query.eq("action", p.card as AuditAction)
  if (p.sort) query = query.order(SORT_COLUMNS[p.sort as keyof typeof SORT_COLUMNS], { ascending: !p.desc, nullsFirst: false })
  const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * p.size, page * p.size - 1)
  if (error) throw new Error(`Could not load the transaction logs: ${error.message}`)

  const rows: AuditRow[] = data.map((r) => ({
    id: r.id ?? 0,
    at: r.created_at ?? "",
    action: r.action ?? "update",
    moduleLabel: r.module_label ?? "",
    recordLabel: r.record_label,
    actorName: r.actor_name,
    actorRole: r.actor_role,
    summary: summaryOf(r.action ?? "update", r.changed_fields, r.old_data, r.new_data),
  }))

  return {
    rows,
    paging: {
      ...p,
      page,
      path: "/admin/audit-logs",
      extra: { table: f.table, from: f.from, to: f.to },
      total,
      counts: Object.fromEntries(ACTIONS.map((a, i) => [a, perAction[i].count ?? 0])),
      any: (all.count ?? 0) > 0,
    },
  }
}

/** One entry with its old and new values, for the window. Null when it does not exist. */
export async function getAuditEntry(id: number): Promise<AuditEntry | null> {
  await requireRole(rolesFor("auditLogs.view"))
  const supabase = await createClient()
  const { data, error } = await supabase.from("audit_logs").select(COLUMNS).eq("id", id).maybeSingle()
  if (error) throw new Error(`Could not load the transaction logs: ${error.message}`)
  return data ? (await withNames(supabase, [toEntry(data as Row)]))[0] : null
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
  return withNames(supabase, (data as Row[]).map(toEntry))
}
