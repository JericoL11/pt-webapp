import { Pencil, Plus, RefreshCw, Trash2, type LucideIcon } from "lucide-react"
import type { AuditAction, AuditEntry } from "@/features/audit/audit.queries"

const ACTION_STYLE: Record<AuditAction, { label: string; icon: LucideIcon; tone: string }> = {
  create: { label: "Created", icon: Plus, tone: "bg-emerald-100 text-emerald-700" },
  update: { label: "Updated", icon: Pencil, tone: "bg-sky-100 text-sky-700" },
  status_change: { label: "Status changed", icon: RefreshCw, tone: "bg-amber-100 text-amber-800" },
  delete: { label: "Deleted", icon: Trash2, tone: "bg-rose-100 text-rose-700" },
}

const WHEN = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })

/** Human wording for a column name: "job_title" becomes "Job title". */
function fieldLabel(name: string) {
  const text = name.replace(/_id$/, "").replace(/_/g, " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function show(value: unknown) {
  if (value === null || value === undefined || value === "") return "empty"
  if (typeof value === "boolean") return value ? "yes" : "no"
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}

/** Columns that carry no meaning for a reader (ids and bookkeeping). */
const HIDDEN_ON_CREATE = new Set([
  "id", "created_at", "created_by", "updated_at", "updated_by", "deleted_at", "customer_id", "vip_updated_by", "vip_updated_at",
  "expense_id", "storage_path", "mechanic_id",
])

function Changes({ entry, hideFields, expanded }: { entry: AuditEntry; hideFields: Set<string>; expanded?: boolean }) {
  if (entry.action === "update" || entry.action === "status_change") {
    const shown = entry.changedFields.filter((f) => !hideFields.has(f))
    // A field kept out of this list (it is shown elsewhere) still gets a line saying it changed, without its text.
    const hidden = entry.changedFields.filter((f) => hideFields.has(f))
    if (shown.length === 0 && hidden.length === 0) return null
    return (
      <ul className="mt-1 space-y-0.5 text-sm">
        {hidden.map((field) => (
          <li key={field} className="text-muted-foreground"><span className="font-medium text-foreground">{fieldLabel(field)}</span> was updated</li>
        ))}
        {shown.map((field) => (
          <li key={field} className="text-muted-foreground">
            <span className="font-medium text-foreground">{fieldLabel(field)}</span>:{" "}
            {show(entry.oldData?.[field])} <span aria-hidden>→</span><span className="sr-only">changed to</span>{" "}
            <span className="text-foreground">{show(entry.newData?.[field])}</span>
          </li>
        ))}
      </ul>
    )
  }
  const source = entry.action === "create" ? entry.newData : entry.oldData
  if (!source) return null
  const fields = Object.entries(source).filter(([key, value]) => !HIDDEN_ON_CREATE.has(key) && !hideFields.has(key) && value !== null && value !== "")
  if (fields.length === 0) return null
  return (
    <details className="mt-1 text-sm" open={expanded}>
      <summary className="cursor-pointer text-muted-foreground">Show details</summary>
      <dl className="mt-1 grid grid-cols-[10rem_1fr] gap-x-3 gap-y-0.5">
        {fields.map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{fieldLabel(key)}</dt>
            <dd className="break-words">{show(value)}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

/**
 * One list of changes, newest first. Used by Admin's Transaction logs page and, later, by the
 * History tab on details pages. Pass showRecord to name the table and record on each line.
 */
export function ActivityTimeline({
  entries, showRecord = false, tableLabels, hideFields, expanded,
}: {
  entries: AuditEntry[]; showRecord?: boolean
  /** Show the values of a created or deleted record at once (the window of one entry). */
  expanded?: boolean
  /** Columns whose text is not repeated here because the page shows it elsewhere (a task's service note): the line says it changed, nothing more. */
  hideFields?: string[]
  /** Friendly names for child records in a History tab, e.g. { vehicles: "Vehicle" }: such a line gets a small tag. */
  tableLabels?: Record<string, string>
}) {
  const hidden = new Set(hideFields ?? [])
  if (entries.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">No changes recorded.</p>
  }
  return (
    <ol className="space-y-4">
      {entries.map((entry) => {
        const style = ACTION_STYLE[entry.action]
        const Icon = style.icon
        return (
          <li key={entry.id} className="flex gap-3">
            <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${style.tone}`}>
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                <span className="font-medium">{style.label}</span>
                {tableLabels?.[entry.tableName] ? <span className="ml-1 rounded-md bg-muted px-1.5 py-0.5 text-xs">{tableLabels[entry.tableName]}</span> : null}
                {showRecord ? <> in <span className="font-mono text-xs">{entry.tableName}</span> <span className="font-mono text-xs text-muted-foreground">{entry.recordId.slice(0, 8)}</span></> : null}
                {" "}by <span className="font-medium">{entry.actorName ?? "the system"}</span>
                {entry.actorRole ? <span className="text-muted-foreground"> ({entry.actorRole.replace("_", " ")})</span> : null}
              </p>
              <p className="text-xs text-muted-foreground">{WHEN.format(new Date(entry.at))}</p>
              {entry.remarks ? <p className="mt-1 text-sm italic">“{entry.remarks}”</p> : null}
              <Changes entry={entry} hideFields={hidden} expanded={expanded} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}
