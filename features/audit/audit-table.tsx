"use client"

import Link from "next/link"
import { Eye } from "lucide-react"
import { type DataColumn, DataTableList, type ServerPaging } from "@/components/layout/data-table"
import { IconTooltip } from "@/components/layout/icon-tooltip"
import { Button } from "@/components/ui/button"
import { ACTION_LABELS, ACTION_VALUES } from "@/features/audit/audit.labels"
import type { AuditRow } from "@/features/audit/audit.queries"
import { listParamsHref } from "@/lib/search-params"

const WHEN = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })

/** The Transaction logs table. The server pages it: `rows` is one page. The eye icon opens the entry's old and new values in a window. */
export function AuditTable({ rows, paging }: { rows: AuditRow[]; paging: ServerPaging }) {
  const here = listParamsHref(paging.path, paging, paging.extra)
  const columns: DataColumn<AuditRow>[] = [
    { id: "when", title: "Date and time", value: (r) => r.at, cell: (r) => <span className="whitespace-nowrap">{WHEN.format(new Date(r.at))}</span>, hideable: false },
    {
      id: "action", title: "Action", value: (r) => ACTION_LABELS[r.action],
      cell: (r) => (
        <>
          {ACTION_LABELS[r.action]}
          <div className="text-xs text-muted-foreground md:hidden">{r.moduleLabel}{r.recordLabel ? ` · ${r.recordLabel}` : ""}</div>
          <div className="text-xs text-muted-foreground lg:hidden">{r.actorName ?? "The system"}</div>
        </>
      ),
    },
    { id: "module", title: "Module", value: (r) => r.moduleLabel, className: "hidden md:table-cell" },
    { id: "record", title: "Record", value: (r) => r.recordLabel, className: "hidden md:table-cell" },
    {
      id: "who", title: "Done by", value: (r) => r.actorName ?? "The system", className: "hidden lg:table-cell",
      cell: (r) => (
        <>
          {r.actorName ?? "The system"}
          {r.actorRole ? <div className="text-xs text-muted-foreground">{r.actorRole.replace("_", " ")}</div> : null}
        </>
      ),
    },
    { title: "What changed", value: (r) => r.summary, sortable: false, className: "hidden xl:table-cell" },
    {
      title: "View", value: () => "", sortable: false, hideable: false, className: "w-16 text-right",
      cell: (r) => (
        <IconTooltip label="View changes">
          <Button asChild variant="ghost" size="icon-sm" aria-label={`View changes: ${ACTION_LABELS[r.action]} ${r.moduleLabel} ${r.recordLabel ?? ""}`}>
            <Link href={`${here}${here.includes("?") ? "&" : "?"}entry=${r.id}`} scroll={false}><Eye /></Link>
          </Button>
        </IconTooltip>
      ),
    },
  ]
  return (
    <DataTableList
      rows={rows} columns={columns} noun="entries" searchHint="Record, person, module or changed field"
      cards={{ of: (r) => r.action, options: ACTION_VALUES.map((a) => ({ value: a, label: ACTION_LABELS[a] })) }} server={paging}
    />
  )
}
